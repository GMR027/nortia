package com.nortia.app

import androidx.lifecycle.viewModelScope
import com.nortia.app.data.ApiClient
import com.nortia.app.data.ApiException
import com.nortia.app.data.FinishedRecording
import com.nortia.app.data.GpxException
import com.nortia.app.data.LocationHelper
import com.nortia.app.data.OfflineQueue
import com.nortia.app.data.Track
import com.nortia.app.data.TrackRecorderStatus
import com.nortia.app.data.TrackStore
import com.nortia.app.data.exportGpx
import com.nortia.app.data.parseGpx
import com.nortia.app.i18n.Strings
import com.nortia.app.map.MapController
import com.nortia.app.service.TrackRecordingService
import com.nortia.app.worker.SyncWorker
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.time.Instant
import java.util.UUID

// ── Recorridos ──────────────────────────────────────────────────────────

fun NortiaViewModel.setRecordingName(name: String) {
    recordingName.value = name
    TrackRecordingService.setSessionName(app, name)
}

fun NortiaViewModel.setRecordingMode(mode: String) {
    if (mode !in recordingModes) return
    recordingMode.value = mode
    TrackRecordingService.setSessionMode(app, mode)
}

fun NortiaViewModel.startRecording(name: String, mode: String) {
    if (session.value == null) {
        say("Inicia sesión para grabar y guardar recorridos.")
        screen.value = AppScreen.Login
        return
    }
    if (!LocationHelper.hasPermission(app)) {
        say("Concede permiso de ubicación para grabar un recorrido.")
        return
    }
    val cleanName = name.trim().ifBlank {
        Strings.trf("Recorrido {0}", java.time.LocalDate.now())
    }.take(80)
    val cleanMode = mode.takeIf { it in recordingModes } ?: "walk"
    recoveryAnnounced = false
    recordingName.value = cleanName
    recordingMode.value = cleanMode
    TrackRecordingService.start(app, cleanName, cleanMode)
}

fun NortiaViewModel.pauseRecording() {
    TrackRecordingService.pause(app)
}

fun NortiaViewModel.resumeRecording() {
    TrackRecordingService.resume(app)
}

fun NortiaViewModel.cancelRecording() {
    TrackRecordingService.cancel(app)
    recordingState.value = RecordingUiState()
}

fun NortiaViewModel.discardRecoveredRecording() {
    if (recordingState.value.status == TrackRecorderStatus.PAUSED) {
        TrackRecordingService.cancel(app)
        recordingState.value = RecordingUiState()
        say("Recorrido descartado.")
    }
}

fun NortiaViewModel.stopRecording() {
    val state = recordingState.value
    if (state.status == TrackRecorderStatus.IDLE) {
        say("No hay una grabación activa.")
        return
    }
    if (state.points < 2) {
        TrackRecordingService.cancel(app)
        recordingState.value = RecordingUiState()
        say("No hubo suficientes puntos GPS para guardar el recorrido.")
        return
    }
    TrackRecordingService.stop(app)
}

fun NortiaViewModel.markWaypoint(label: String = ""): Boolean {
    val waypoint = TrackRecordingService.markWaypoint(app, label)
    if (waypoint == null) {
        say("Espera a que llegue la primera ubicación para marcar un punto.")
        return false
    }
    say("Punto marcado.")
    return true
}

fun NortiaViewModel.removeWaypoint(index: Int) {
    TrackRecordingService.removeWaypoint(app, index)
}

internal fun NortiaViewModel.handleFinishedRecording(finished: FinishedRecording) {
    // Sin sesión también se conserva: se sube al iniciar sesión.
    val recorded = finished.recorded
    if (recorded.points.size < 2) return
    val now = Instant.now().toString()
    val track = Track(
        id = UUID.randomUUID().toString(),
        userId = session.value?.userId,
        name = finished.name.trim().ifBlank {
            Strings.trf("Recorrido {0}", recorded.startedAt.take(10))
        }.take(80),
        mode = finished.mode.takeIf { it in recordingModes } ?: "walk",
        startedAt = recorded.startedAt,
        endedAt = recorded.endedAt,
        distanceM = recorded.distanceM,
        ascentM = recorded.ascentM,
        durationS = recorded.durationS,
        points = recorded.points,
        elevationProfile = recorded.elevationProfile,
        createdAt = now,
        pending = true,
        waypoints = recorded.waypoints,
    )
    saveNewTrack(track)
}

internal fun NortiaViewModel.saveNewTrack(track: Track) {
    // Al arrancar, la lista en memoria aún está vacía: se parte de lo guardado en disco.
    val known = tracks.value.ifEmpty { TrackStore.loadLocal(app) }
    val merged = listOf(track) + known.filterNot { it.id == track.id }
    tracks.value = merged
    TrackStore.saveLocal(app, merged)
    syncMapTracks()
    lastRecordedTrackId.value = track.id
    screen.value = AppScreen.TrackDetail(track.id)
    val current = session.value
    if (current == null) {
        say("Recorrido guardado en este dispositivo. Inicia sesión para sincronizarlo.")
        return
    }
    viewModelScope.launch {
        try {
            ApiClient.upsertTrack(current.accessToken, current.userId, track)
            markTrackSynced(track.id, null)
            say("Recorrido guardado.")
        } catch (e: Exception) {
            // Se encola siempre: un recorrido grabado no se puede repetir.
            queueTrack(track)
            if (isNetworkFailure(e)) {
                updateTrackState(track.id) { it.copy(pending = true, syncError = "Pendiente de sincronizar") }
                say("Recorrido guardado sin conexión. Se sincronizará al recuperar señal.")
            } else {
                val msg = (e as? ApiException)?.message ?: Strings.tr("No pudimos sincronizar el recorrido.")
                updateTrackState(track.id) { it.copy(pending = true, syncError = msg) }
                say(msg)
            }
        }
    }
}

internal suspend fun NortiaViewModel.queueTrack(track: Track) {
    if (track.id !in OfflineQueue.pendingTrackIds(app)) {
        OfflineQueue.enqueue(app, "track_upsert", TrackStore.pendingTrackPayload(track))
    }
    SyncWorker.schedule(app)
    syncPendingCount()
}

internal fun NortiaViewModel.markTrackSynced(id: String, error: String?) {
    updateTrackState(id) { it.copy(pending = error != null, syncError = error) }
}

internal fun NortiaViewModel.updateTrackState(id: String, transform: (Track) -> Track) {
    val next = tracks.value.map { if (it.id == id) transform(it) else it }
    tracks.value = next
    TrackStore.saveLocal(app, next)
    syncMapTracks()
}

fun NortiaViewModel.loadTracks() {
    val current = session.value
    val local = TrackStore.loadLocal(app)
        .filter { current == null || it.userId == null || it.userId == current.userId }
    if (current == null) {
        tracks.value = local.sortedByDescending { it.startedAt }
        syncMapTracks()
        return
    }
    tracksLoading.value = true
    tracksError.value = null
    viewModelScope.launch {
        try {
            val server = ApiClient.fetchTracks(current.accessToken)
            val localById = local.associateBy { it.id }
            val serverIds = server.map { it.id }.toSet()
            val queuedIds = withContext(Dispatchers.IO) { OfflineQueue.pendingTrackIds(app) }
            val waiting = local.filter { it.pending && it.id !in serverIds }
                .map { it.copy(userId = current.userId) }
            val merged = (server.map { s ->
                val l = localById[s.id]
                if (l != null && l.pending && l.id in queuedIds) l else s
            } + waiting)
                .sortedByDescending { it.startedAt }
            tracks.value = merged
            TrackStore.saveLocal(app, merged)
            // Recorridos que se guardaron aquí pero nunca llegaron a la cola.
            for (track in waiting) {
                if (track.id !in queuedIds && track.points.size >= 2) queueTrack(track)
            }
        } catch (e: Exception) {
            tracks.value = local.sortedByDescending { it.startedAt }
            tracksError.value = if (isNetworkFailure(e)) {
                Strings.tr("Sin conexión: mostrando recorridos guardados en este dispositivo.")
            } else {
                (e as? ApiException)?.message ?: Strings.tr("No pudimos cargar tus recorridos.")
            }
        } finally {
            tracksLoading.value = false
            syncMapTracks()
        }
    }
}

fun NortiaViewModel.importGpx(text: String, fileName: String) {
    val current = session.value
    if (current == null) {
        say("Inicia sesión para importar recorridos.")
        screen.value = AppScreen.Login
        return
    }
    val imported = try {
        parseGpx(text, fileName)
    } catch (e: GpxException) {
        say(e.message ?: Strings.tr("El archivo GPX no es válido."))
        return
    } catch (_: Exception) {
        say("No pudimos leer el archivo GPX.")
        return
    }
    val now = Instant.now().toString()
    val track = Track(
        id = UUID.randomUUID().toString(),
        userId = current.userId,
        name = imported.name,
        mode = imported.mode,
        startedAt = imported.recorded.startedAt,
        endedAt = imported.recorded.endedAt,
        distanceM = imported.recorded.distanceM,
        ascentM = imported.recorded.ascentM,
        durationS = imported.recorded.durationS,
        points = imported.recorded.points,
        elevationProfile = imported.recorded.elevationProfile,
        createdAt = now,
        pending = true,
        waypoints = imported.waypoints,
    )
    saveNewTrack(track)
}

fun NortiaViewModel.deleteTrack(track: Track) {
    tracks.value = tracks.value.filterNot { it.id == track.id }
    TrackStore.saveLocal(app, tracks.value)
    if (selectedMapTrackId.value == track.id) {
        selectedMapTrackId.value = null
    }
    syncMapTracks()
    if (screen.value == AppScreen.TrackDetail(track.id)) screen.value = AppScreen.Tracks
    val current = session.value ?: return
    viewModelScope.launch {
        OfflineQueue.removeByTypePayload(app, "track_upsert") { it.optString("id") == track.id }
        try {
            ApiClient.deleteTrack(current.accessToken, track.id)
            say("Recorrido eliminado.")
        } catch (e: Exception) {
            if (isNetworkFailure(e)) {
                OfflineQueue.enqueue(app, "track_delete", JSONObject().put("id", track.id))
                SyncWorker.schedule(app)
                syncPendingCount()
                say("Recorrido eliminado sin conexión. Se sincronizará al recuperar señal.")
            } else {
                say((e as? ApiException)?.message ?: Strings.tr("No pudimos eliminar el recorrido."))
            }
        }
    }
}

fun NortiaViewModel.exportTrackGpx(track: Track): String? {
    return try {
        exportGpx(track)
    } catch (e: GpxException) {
        say(e.message ?: Strings.tr("No pudimos exportar el recorrido."))
        null
    } catch (_: Exception) {
        say("No pudimos exportar el recorrido.")
        null
    }
}

fun NortiaViewModel.findTrack(id: String): Track? = tracks.value.firstOrNull { it.id == id }

// ── Capa de recorridos en el mapa ───────────────────────────────────────

internal fun NortiaViewModel.syncMapTracks(target: MapController? = map()) {
    val list = tracks.value
    val selected = selectedMapTrackId.value
    if (selected != null && list.none { it.id == selected }) {
        selectedMapTrackId.value = null
    }
    target?.setTracks(list, mapTracksVisible.value, selectedMapTrackId.value)
}

fun NortiaViewModel.toggleMapTracks() {
    val next = !mapTracksVisible.value
    mapTracksVisible.value = next
    map()?.setTracksVisible(next)
}

fun NortiaViewModel.selectMapTrack(trackId: String) {
    val track = tracks.value.firstOrNull { it.id == trackId } ?: return
    selectedMapTrackId.value = track.id
    selectedPoint.value = null
    selectedPoi.value = null
    selectedResult.value = null
    map()?.setSelectedPoint(null)
    map()?.setSearchResult(null)
    map()?.setSelectedTrack(track.id)
}

fun NortiaViewModel.closeMapTrackSelection() {
    selectedMapTrackId.value = null
    map()?.setSelectedTrack(null)
}

fun NortiaViewModel.openTrackOnMap(trackId: String) {
    val track = tracks.value.firstOrNull { it.id == trackId } ?: return
    selectedMapTrackId.value = track.id
    mapTracksVisible.value = true
    screen.value = AppScreen.Map
    val target = map()
    if (target != null) {
        target.setTracks(tracks.value, true, track.id)
        target.fitTrack(track)
    }
}
