package com.nortia.app

import androidx.lifecycle.viewModelScope
import com.nortia.app.data.ApiClient
import com.nortia.app.data.ApiException
import com.nortia.app.data.GeoPoint
import com.nortia.app.data.LocationHelper
import com.nortia.app.data.OfflineQueue
import com.nortia.app.data.writeTextAtomic
import com.nortia.app.data.PoiCategory
import com.nortia.app.data.PoiIcons
import com.nortia.app.data.PlaceMarkerImage
import com.nortia.app.data.PlaceMarkerImageCache
import com.nortia.app.data.PlaceMarkerImageException
import com.nortia.app.data.Profile
import com.nortia.app.data.TrackRecorderStatus
import com.nortia.app.data.UserSession
import com.nortia.app.data.optStringOrNull
import com.nortia.app.i18n.Strings
import com.nortia.app.map.MapController
import com.nortia.app.worker.NotificationWorker
import com.nortia.app.worker.SyncWorker
import com.nortia.app.worker.UpdateCheckWorker
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.UUID
import org.maplibre.android.camera.CameraPosition
import org.maplibre.android.geometry.LatLng

// ── Marcadores personales de lugares ────────────────────────────────────

internal fun NortiaViewModel.placeMarkersCacheFile(): File = File(app.filesDir, "place_markers_cache.json")

internal fun NortiaViewModel.savePersonalPlaceMarkersCache(list: List<PoiCategory>) {
    try {
        val arr = JSONArray()
        for (cat in list) {
            arr.put(
                JSONObject()
                    .put("id", cat.id)
                    .put("slug", cat.slug)
                    .put("name_es", cat.nameEs)
                    .put("name_en", cat.nameEn)
                    .put("icon", cat.icon)
                    .put("active", cat.active)
                    .put("user_id", cat.userId ?: JSONObject.NULL)
                    .put("image_path", cat.imagePath ?: JSONObject.NULL),
            )
        }
        placeMarkersCacheFile().writeTextAtomic(arr.toString())
    } catch (_: Exception) {
    }
}

internal fun NortiaViewModel.loadPersonalPlaceMarkersCache(): List<PoiCategory> {
    return try {
        val file = placeMarkersCacheFile()
        if (!file.exists()) emptyList() else {
            val arr = JSONArray(file.readText())
            val result = ArrayList<PoiCategory>(arr.length())
            for (i in 0 until arr.length()) {
                val item = arr.optJSONObject(i) ?: continue
                result.add(
                    PoiCategory(
                        id = item.optString("id"),
                        slug = item.optString("slug"),
                        nameEs = item.optString("name_es"),
                        nameEn = item.optString("name_en"),
                        icon = item.optString("icon"),
                        osmTags = emptyMap(),
                        active = item.optBoolean("active", true),
                        userId = item.optStringOrNull("user_id"),
                        imagePath = item.optStringOrNull("image_path"),
                    ),
                )
            }
            result
        }
    } catch (_: Exception) {
        emptyList()
    }
}

internal fun NortiaViewModel.registerPlaceMarkerImage(path: String, file: File) {
    placeMarkerImageFiles.value = placeMarkerImageFiles.value + (path to file)
    placeMarkerImageModels.value = placeMarkerImageModels.value + (path to file)
}

internal fun NortiaViewModel.clearPlaceMarkerImage(path: String) {
    placeMarkerImageFiles.value = placeMarkerImageFiles.value - path
    placeMarkerImageModels.value = placeMarkerImageModels.value - path
}

internal fun NortiaViewModel.pendingPlaceIds(): Set<String> = try {
    OfflineQueue.load(app)
        .filter { it.type == "place_upsert" || it.type == "place_favorite" }
        .mapNotNull { it.payload.optStringOrNull("id") }
        .toSet()
} catch (_: Exception) {
    emptySet()
}

internal fun NortiaViewModel.syncPlaceMarkerMapData() {
    map()?.setPlaceMarkerData(
        allPlaceCategories(),
        placeMarkerImageFiles.value,
        pendingPlaceIds(),
    )
}

/**
 * Carga las imágenes de los marcadores personales desde la caché local y,
 * si faltan, las descarga con una URL firmada para tenerlas sin conexión.
 */
internal fun NortiaViewModel.ensurePlaceMarkerImages(markers: List<PoiCategory>) {
    val paths = markers.mapNotNull { it.imagePath?.takeIf { p -> p.isNotBlank() } }
    val valid = paths.toSet()
    val files = placeMarkerImageFiles.value.filterKeys { it in valid }.toMutableMap()
    val models = placeMarkerImageModels.value.filterKeys { it in valid }.toMutableMap()
    var changed = files.size != placeMarkerImageFiles.value.size || models.size != placeMarkerImageModels.value.size
    for (path in paths) {
        if (models.containsKey(path)) continue
        val cached = PlaceMarkerImageCache.readFile(app, path)
        if (cached != null) {
            files[path] = cached
            models[path] = cached
            changed = true
        }
    }
    if (changed) {
        placeMarkerImageFiles.value = files
        placeMarkerImageModels.value = models
    }
    val current = session.value ?: run {
        syncPlaceMarkerMapData()
        return
    }
    val missing = paths.filter { !models.containsKey(it) && markerImageRequests.add(it) }
    if (missing.isEmpty()) {
        syncPlaceMarkerMapData()
        return
    }
    viewModelScope.launch {
        try {
            for (path in missing) {
                try {
                    val url = ApiClient.signedMarkerUrl(current.accessToken, path)
                    if (url != null) {
                        val bytes = ApiClient.downloadBytes(url)
                        val file = bytes?.let { PlaceMarkerImageCache.save(app, path, it) }
                        if (file != null) {
                            registerPlaceMarkerImage(path, file)
                        } else {
                            placeMarkerImageModels.value = placeMarkerImageModels.value + (path to url)
                        }
                    }
                } catch (_: Exception) {
                } finally {
                    markerImageRequests.remove(path)
                }
            }
        } finally {
            syncPlaceMarkerMapData()
        }
    }
}

fun NortiaViewModel.loadPersonalPlaceMarkers() {
    val current = session.value ?: return
    personalPlaceMarkersLoading.value = true
    personalPlaceMarkersError.value = null
    viewModelScope.launch {
        try {
            val list = ApiClient.fetchPersonalPlaceMarkers(current.accessToken, current.userId)
            personalPlaceMarkers.value = list
            savePersonalPlaceMarkersCache(list)
            ensurePlaceMarkerImages(list)
            syncPlaceMarkerMapData()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            val cached = loadPersonalPlaceMarkersCache()
            if (cached.isNotEmpty() && isNetworkFailure(e)) {
                personalPlaceMarkers.value = cached
                ensurePlaceMarkerImages(cached)
                syncPlaceMarkerMapData()
                personalPlaceMarkersError.value = Strings.tr("Sin conexión: mostrando tus marcadores guardados en este dispositivo.")
            } else {
                if (cached.isNotEmpty() && personalPlaceMarkers.value.isEmpty()) {
                    personalPlaceMarkers.value = cached
                    ensurePlaceMarkerImages(cached)
                    syncPlaceMarkerMapData()
                }
                personalPlaceMarkersError.value =
                    (e as? ApiException)?.message ?: Strings.tr("No pudimos cargar tus marcadores. Revisa tu conexión e inténtalo de nuevo.")
            }
        } finally {
            personalPlaceMarkersLoading.value = false
        }
    }
}

fun NortiaViewModel.clearPlaceMarkersError() {
    personalPlaceMarkersError.value = null
}

fun NortiaViewModel.updatePlaceMarker(
    marker: PoiCategory,
    name: String,
    icon: String,
    imageBytes: ByteArray?,
    removeImage: Boolean,
    onDone: (String?, PoiCategory?) -> Unit = { _, _ -> },
) {
    val current = session.value ?: run {
        onDone(Strings.tr("Inicia sesión para guardar marcadores."), null)
        return
    }
    val clean = name.trim()
    if (clean.isEmpty()) {
        onDone(Strings.tr("Escribe un nombre para el marcador."), null)
        return
    }
    if (clean.length > PlaceMarkerImage.MAX_NAME_LENGTH) {
        onDone(Strings.tr("El nombre del marcador es demasiado largo."), null)
        return
    }
    if (placeMarkerBusy.value) return
    placeMarkerBusy.value = true
    viewModelScope.launch {
        val previousPath = marker.imagePath
        var uploadedPath: String? = null
        var newLocalFile: File? = null
        try {
            val prepared = imageBytes?.let { withContext(Dispatchers.IO) { PlaceMarkerImage.prepare(it) } }
            val normalizedIcon = PoiIcons.normalize(icon)
            if (prepared != null) {
                val path = "${current.userId}/place-markers/${marker.id}-${UUID.randomUUID()}.png"
                ApiClient.uploadMarkerImage(current.accessToken, path, prepared, "image/png")
                uploadedPath = path
                newLocalFile = PlaceMarkerImageCache.save(app, path, prepared)
            }
            val nextPath = when {
                uploadedPath != null -> uploadedPath
                removeImage -> null
                else -> previousPath
            }
            ApiClient.updatePlaceMarker(current.accessToken, current.userId, marker.id, clean, normalizedIcon, nextPath)
            val updated = marker.copy(
                nameEs = clean,
                nameEn = clean,
                icon = normalizedIcon,
                imagePath = nextPath,
            )
            personalPlaceMarkers.value = personalPlaceMarkers.value.map { if (it.id == marker.id) updated else it }
            savePersonalPlaceMarkersCache(personalPlaceMarkers.value)
            if (uploadedPath != null && newLocalFile != null) {
                registerPlaceMarkerImage(uploadedPath, newLocalFile)
            }
            if (previousPath != null && previousPath != nextPath) {
                PlaceMarkerImageCache.delete(app, previousPath)
                clearPlaceMarkerImage(previousPath)
                runCatching { ApiClient.deleteMarkerImage(current.accessToken, previousPath) }
            }
            ensurePlaceMarkerImages(personalPlaceMarkers.value)
            syncPlaceMarkerMapData()
            say("Marcador actualizado.")
            placeMarkerBusy.value = false
            onDone(null, updated)
        } catch (e: CancellationException) {
            if (uploadedPath != null) runCatching { ApiClient.deleteMarkerImage(current.accessToken, uploadedPath) }
            if (uploadedPath != null) PlaceMarkerImageCache.delete(app, uploadedPath)
            placeMarkerBusy.value = false
            throw e
        } catch (e: PlaceMarkerImageException) {
            if (uploadedPath != null) {
                runCatching { ApiClient.deleteMarkerImage(current.accessToken, uploadedPath) }
                PlaceMarkerImageCache.delete(app, uploadedPath)
            }
            placeMarkerBusy.value = false
            onDone(e.message ?: Strings.tr("No pudimos preparar la imagen. Inténtalo de nuevo."), null)
        } catch (e: Exception) {
            if (uploadedPath != null) {
                runCatching { ApiClient.deleteMarkerImage(current.accessToken, uploadedPath) }
                PlaceMarkerImageCache.delete(app, uploadedPath)
            }
            placeMarkerBusy.value = false
            onDone(placeMarkerErrorMessage(e, "No pudimos guardar el marcador. Inténtalo de nuevo."), null)
        }
    }
}

fun NortiaViewModel.deletePlaceMarker(marker: PoiCategory, onDone: (String?) -> Unit = {}) {
    val current = session.value ?: run {
        onDone(Strings.tr("Inicia sesión para eliminar marcadores."))
        return
    }
    if (placeMarkerBusy.value) return
    placeMarkerBusy.value = true
    viewModelScope.launch {
        try {
            ApiClient.deletePlaceMarker(current.accessToken, current.userId, marker.id)
            personalPlaceMarkers.value = personalPlaceMarkers.value.filterNot { it.id == marker.id }
            savePersonalPlaceMarkersCache(personalPlaceMarkers.value)
            marker.imagePath?.let { path ->
                PlaceMarkerImageCache.delete(app, path)
                clearPlaceMarkerImage(path)
                runCatching { ApiClient.deleteMarkerImage(current.accessToken, path) }
            }
            if (savedPlaces.value.any { it.categoryId == marker.id }) {
                val updated = savedPlaces.value.map { place ->
                    if (place.categoryId == marker.id) {
                        place.copy(
                            categoryId = null,
                            categoryName = null,
                            categoryNameEn = null,
                            categorySlug = null,
                            categoryIcon = null,
                            categoryImagePath = null,
                        )
                    } else {
                        place
                    }
                }
                savedPlaces.value = updated
                savePlacesCache(updated)
                map()?.setSavedPlaces(updated)
            }
            ensurePlaceMarkerImages(personalPlaceMarkers.value)
            syncPlaceMarkerMapData()
            say("Marcador eliminado.")
            placeMarkerBusy.value = false
            onDone(null)
        } catch (e: CancellationException) {
            placeMarkerBusy.value = false
            throw e
        } catch (e: Exception) {
            placeMarkerBusy.value = false
            onDone(placeMarkerErrorMessage(e, "No pudimos eliminar el marcador. Inténtalo de nuevo."))
        }
    }
}

/** El servidor ya no acepta la sesión. Los datos locales se conservan hasta volver a entrar. */
internal fun NortiaViewModel.onSessionExpired() {
    say("Tu sesión caducó. Vuelve a iniciar sesión para sincronizar tus datos.")
    val busy = screen.value == AppScreen.Navigation ||
        recordingState.value.status != TrackRecorderStatus.IDLE
    if (!busy) screen.value = AppScreen.Login
}

internal fun NortiaViewModel.restoreSession() {
    val stored = session.value ?: return
    viewModelScope.launch {
        // ApiClient renueva la sesión sola cuando hace falta.
        val current = stored
        try {
            val p = ApiClient.fetchProfile(current.accessToken, current.userId)
            profile.value = p
            if (p != null && p.onboardedAt == null) {
                screen.value = AppScreen.Onboarding
            }
        } catch (_: Exception) {
        }
        applyServerSettings(current)
        loadSecurity(silent = true)
        loadPersonalPlaceMarkers()
        loadSavedPlaces()
        refreshNotifications()
        loadTracks()
        loadOfflineRegions()
        loadLegal()
        NotificationWorker.schedule(app)
        SyncWorker.schedule(app)
        syncPendingCount()
    }
}

internal fun NortiaViewModel.afterLogin(current: UserSession, p: Profile?) {
    store.saveSession(current)
    session.value = current
    profile.value = p
    account.value = null
    mfaFactors.value = emptyList()
    pendingMfaSession.value = null
    NotificationWorker.schedule(app)
    SyncWorker.schedule(app)
    UpdateCheckWorker.schedule(app)
    viewModelScope.launch { applyServerSettings(current) }
    loadSecurity(silent = true)
    loadPersonalPlaceMarkers()
    loadSavedPlaces()
    refreshNotifications()
    loadTracks()
    loadOfflineRegions()
    loadLegal()
    checkVersionsAndAnnouncements()
    syncPendingCount()
    syncOfflineStatuses(offlineLocal.value)
}

fun NortiaViewModel.attachMapController(controller: MapController) {
    this.controller = controller
    controller.onMapClick = { point -> onMapClick(point) }
    controller.onPoiClick = { poi -> selectPoi(poi) }
    controller.onSavedPlaceClick = { placeId ->
        val place = savedPlaces.value.firstOrNull { it.id == placeId }
        if (place != null) {
            loadPhotoUrls(place.photoPaths)
            screen.value = AppScreen.PlaceDetail(placeId)
        }
    }
    controller.onCameraIdle = { bounds -> onCameraIdle(bounds) }
    controller.onTrackClick = { trackId -> selectMapTrack(trackId) }
    applyMapStyle(controller)
    controller.setMap3DImmersive(map3DImmersive.value)
    controller.setReduceMotion(a11yReduceMotion.value)
    controller.setMarkerSettings(
        markerSettings.value,
        markerLocalFile.value,
        mapMarkerSize.value,
    )
    controller.set3D(is3D.value)
    controller.setUserLocation(userLocation.value, userHeading.value)
    controller.setSelectedPoint(selectedPoint.value)
    controller.setSearchResult(selectedResult.value)
    controller.setPois(pois.value, categories.value)
    controller.setSavedPlaces(savedPlaces.value)
    controller.setPlaceMarkerData(allPlaceCategories(), placeMarkerImageFiles.value, pendingPlaceIds())
    controller.setRoute(route.value)
    route.value?.let { controller.fitRoute(it) }
    syncMapTracks(controller)
    selectedMapTrackId.value?.let { id ->
        tracks.value.firstOrNull { it.id == id }?.let { controller.fitTrack(it) }
    }
    viewModelScope.launch {
        delay(800)
        if (this@attachMapController.controller !== controller) return@launch
        val bounds = controller.visibleBounds()
        if (bounds != null) {
            lastBounds = bounds
            mapBounds.value = bounds
            poiJob?.cancel()
            poiJob = viewModelScope.launch { loadPois(bounds) }
        }
    }
}

fun NortiaViewModel.detachMapController(controller: MapController) {
    lastMapCamera = runCatching { controller.map.cameraPosition }.getOrNull() ?: lastMapCamera
    if (this.controller === controller) this.controller = null
}

/**
 * Cámara con la que se abre el mapa principal: tu ubicación o, sin ella, donde
 * lo dejaste. Es null solo si no se conoce ninguna de las dos.
 */
fun NortiaViewModel.initialMapCamera(): CameraPosition? {
    val point = userLocation.value ?: if (locationConsent.value) {
        LocationHelper.lastKnownLocation(app)?.let { GeoPoint(it.latitude, it.longitude) }
    } else {
        null
    }
    if (point == null) return lastMapCamera
    return CameraPosition.Builder()
        .target(LatLng(point.lat, point.lng))
        .zoom(MapController.USER_ZOOM)
        .build()
}

/** La navegación tiene la posición más reciente; el mapa principal la usa al volver. */
fun NortiaViewModel.onNavigationLocation(point: GeoPoint, heading: Double?) {
    if (!locationConsent.value) return
    userLocation.value = point
    userHeading.value = heading
}

fun NortiaViewModel.consumeMessage() {
    message.value = null
}

fun NortiaViewModel.showMessage(text: String) {
    message.value = Strings.tr(text)
}

fun NortiaViewModel.mapZoomIn() {
    map()?.zoomIn()
}

fun NortiaViewModel.mapZoomOut() {
    map()?.zoomOut()
}

internal fun NortiaViewModel.say(text: String) {
    message.value = Strings.tr(text)
}

internal fun NortiaViewModel.map(): MapController? = controller
