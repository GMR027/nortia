package com.nortia.app

import androidx.lifecycle.viewModelScope
import com.nortia.app.data.ApiClient
import com.nortia.app.data.ApiException
import com.nortia.app.data.OfflineMapsManager
import com.nortia.app.data.OfflineRegion
import com.nortia.app.data.RoutePackCatalogEntry
import com.nortia.app.data.RoutePacksManager
import com.nortia.app.i18n.AppLocale
import com.nortia.app.i18n.Strings
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.time.Instant
import java.util.UUID

// ── Mapas sin conexión ─────────────────────────────────────────────────

internal fun NortiaViewModel.syncOfflineStatuses(states: Map<String, com.nortia.app.data.LocalOfflineRegion>) {
    val current = session.value ?: return
    for ((id, st) in states) {
        if (st.status == "ready" || st.status == "failed") {
            if (syncedOfflineStatus[id] == st.status) continue
            syncedOfflineStatus[id] = st.status
            viewModelScope.launch {
                try {
                    val totalBytes = if (st.status == "ready") {
                        maxOf(st.totalBytes ?: 0L, st.downloadedBytes)
                    } else st.totalBytes
                    val patch = JSONObject()
                        .put("status", st.status)
                        .put("progress_percent", if (st.status == "ready") 100 else st.progress.coerceIn(0, 100))
                        .put("downloaded_bytes", st.downloadedBytes.coerceAtLeast(0))
                    (totalBytes)?.let { patch.put("total_bytes", it) }
                    if (st.status == "ready") patch.put("completed_at", Instant.now().toString())
                    patch.put("last_error", st.lastError ?: JSONObject.NULL)
                    ApiClient.upsertOfflineDownload(current.accessToken, current.userId, id, patch)
                } catch (_: Exception) {
                }
            }
        }
    }
}

fun NortiaViewModel.loadRoutePacks() {
    if (routePackCatalogLoading.value) return
    routePackCatalogLoading.value = true
    routePackCatalogError.value = null
    viewModelScope.launch {
        try {
            val list = RoutePacksManager.fetchCatalog()
            routePackCatalog.value = list
            routePackCatalogError.value = null
        } catch (e: Exception) {
            if (routePackCatalog.value.isEmpty()) {
                routePackCatalog.value = RoutePacksManager.cachedCatalog()
            }
            routePackCatalogError.value =
                e.message ?: Strings.tr("No pudimos cargar el catálogo de rutas.")
        } finally {
            routePackCatalogLoading.value = false
        }
    }
}

fun NortiaViewModel.downloadRoutePack(pack: RoutePackCatalogEntry) {
    val active = RoutePacksManager.downloadState.value
    if (active?.isActive == true) {
        say(Strings.tr("Ya hay una descarga de rutas en curso."))
        return
    }
    val name = pack.displayName(AppLocale.current == "en")
    routePackJob = viewModelScope.launch {
        try {
            RoutePacksManager.install(pack)
            say(Strings.trf("Paquete de rutas instalado: {0}", name))
        } catch (_: CancellationException) {
            // Descarga cancelada por el usuario.
        } catch (e: Exception) {
            say(e.message ?: Strings.tr("No pudimos descargar el paquete de rutas."))
        }
    }
}

fun NortiaViewModel.cancelRoutePackDownload() {
    val active = RoutePacksManager.downloadState.value
    if (active?.isActive == true) {
        RoutePacksManager.cancelDownload()
        routePackJob?.cancel()
        routePackJob = null
    }
}

fun NortiaViewModel.deleteRoutePack(packId: String) {
    if (RoutePacksManager.downloadState.value?.isActive == true &&
        RoutePacksManager.downloadState.value?.packId == packId
    ) {
        cancelRoutePackDownload()
    }
    if (RoutePacksManager.delete(packId)) {
        say(Strings.tr("Paquete de rutas eliminado."))
    } else {
        say(Strings.tr("No pudimos eliminar el paquete de rutas."))
    }
}

fun NortiaViewModel.loadOfflineRegions() {
    val token = session.value?.accessToken
    offlineLoading.value = true
    offlineError.value = null
    viewModelScope.launch {
        try {
            offlineRegions.value = ApiClient.fetchOfflineRegions(token)
        } catch (e: Exception) {
            if (offlineRegions.value.isEmpty()) {
                offlineError.value = (e as? ApiException)?.message ?: Strings.tr("No pudimos cargar las regiones sin conexión.")
            }
        } finally {
            offlineLoading.value = false
        }
    }
}

fun NortiaViewModel.startOfflineDownload(region: OfflineRegion) {
    val estimate = OfflineMapsManager.estimateRegionBytes(region)
    val maxBytes = OfflineMapsManager.MAX_REGION_BYTES
    if (estimate > maxBytes) {
        say(Strings.trf("La región supera el máximo de {0} por descarga.", OfflineMapsManager.formatBytes(maxBytes)))
        return
    }
    val localStates = offlineLocal.value
    val existing = localStates[region.id]
    if (existing?.status == "ready") {
        say("Esta región ya está descargada.")
        return
    }
    val used = localStates.values
        .filter { it.status == "downloading" || it.status == "ready" }
        .sumOf { it.downloadedBytes.coerceAtLeast(0) }
    val quota = OfflineMapsManager.quotaBytes(app)
    if (used + estimate > quota) {
        say(Strings.trf("No hay cuota suficiente. Usa {0} de {1}.", OfflineMapsManager.formatBytes(used), OfflineMapsManager.formatBytes(quota)))
        return
    }
    OfflineMapsManager.startDownload(app, region, region.localizedName(AppLocale.current))
    val current = session.value
    if (current != null) {
        viewModelScope.launch {
            try {
                ApiClient.upsertOfflineDownload(
                    current.accessToken,
                    current.userId,
                    region.id,
                    JSONObject()
                        .put("status", "downloading")
                        .put("progress_percent", 0)
                        .put("downloaded_bytes", 0)
                        .put("total_bytes", estimate)
                        .put("started_at", Instant.now().toString())
                        .put("last_error", JSONObject.NULL),
                )
            } catch (_: Exception) {
            }
        }
    }
    say(Strings.trf("Descarga iniciada: {0}", region.localizedName(AppLocale.current)))
}

fun NortiaViewModel.pauseOfflineDownload(regionId: String) {
    OfflineMapsManager.pause(regionId)
}

fun NortiaViewModel.resumeOfflineDownload(region: OfflineRegion) {
    val current = session.value
    if (current != null) {
        viewModelScope.launch {
            try {
                ApiClient.upsertOfflineDownload(
                    current.accessToken,
                    current.userId,
                    region.id,
                    JSONObject().put("status", "downloading").put("last_error", JSONObject.NULL),
                )
            } catch (_: Exception) {
            }
        }
    }
    OfflineMapsManager.resume(app, region)
}

fun NortiaViewModel.deleteOfflineDownload(regionId: String) {
    OfflineMapsManager.delete(regionId)
    syncedOfflineStatus.remove(regionId)
    val current = session.value
    if (current != null) {
        viewModelScope.launch {
            try {
                ApiClient.deleteOfflineDownload(current.accessToken, current.userId, regionId)
            } catch (_: Exception) {
            }
        }
    }
    say("Descarga eliminada.")
}

fun NortiaViewModel.deleteAllOfflineDownloads() {
    OfflineMapsManager.deleteAllLocal(app)
    val current = session.value
    if (current != null) {
        viewModelScope.launch {
            try {
                val currentRegions = offlineRegions.value
                for (region in currentRegions) {
                    runCatching { ApiClient.deleteOfflineDownload(current.accessToken, current.userId, region.id) }
                }
            } catch (_: Exception) {
            }
        }
    }
    syncedOfflineStatus.clear()
    say("Mapas sin conexión eliminados.")
}

fun NortiaViewModel.downloadCurrentArea(name: String) {
    val bounds = mapBounds.value ?: lastBounds ?: run {
        say("Mueve el mapa para elegir la zona que quieres descargar.")
        return
    }
    if (bounds.east - bounds.west > 4.0 || bounds.north - bounds.south > 4.0) {
        say("Acerca el mapa para descargar una zona más pequeña.")
        return
    }
    val cleanName = name.trim().ifBlank { Strings.tr("Zona visible") }.take(60)
    val estimateRegion = OfflineRegion(
        id = "temp",
        slug = "temp",
        nameEs = cleanName,
        nameEn = cleanName,
        ownerId = session.value?.userId,
        minLng = bounds.west,
        minLat = bounds.south,
        maxLng = bounds.east,
        maxLat = bounds.north,
        minZoom = 10,
        maxZoom = 14,
        version = "local",
        sizeBytes = 0,
        sourceUrl = null,
        isActive = true,
    )
    val estimate = OfflineMapsManager.estimateRegionBytes(estimateRegion)
    if (estimate > OfflineMapsManager.MAX_REGION_BYTES) {
        say("La zona es demasiado grande. Acerca el mapa o elige una región más pequeña.")
        return
    }
    val current = session.value
    if (current == null) {
        val guestRegion = estimateRegion.copy(
            id = UUID.randomUUID().toString(),
            slug = "zona-local",
            sizeBytes = estimate,
            version = "local-${System.currentTimeMillis()}",
        )
        startOfflineDownload(guestRegion)
        return
    }
    viewModelScope.launch {
        try {
            val created = ApiClient.createOfflineRegion(
                token = current.accessToken,
                userId = current.userId,
                name = cleanName,
                minLat = bounds.south,
                minLng = bounds.west,
                maxLat = bounds.north,
                maxLng = bounds.east,
                minZoom = 10,
                maxZoom = 14,
                sizeBytes = estimate,
            )
            offlineRegions.value = offlineRegions.value + created
            startOfflineDownload(created)
        } catch (e: Exception) {
            if (isNetworkFailure(e)) {
                val guestRegion = estimateRegion.copy(
                    id = UUID.randomUUID().toString(),
                    slug = "zona-local",
                    sizeBytes = estimate,
                    version = "local-${System.currentTimeMillis()}",
                )
                startOfflineDownload(guestRegion)
                say("Sin conexión: la zona se guardará solo en este dispositivo.")
            } else {
                say((e as? ApiException)?.message ?: Strings.tr("No pudimos crear la zona sin conexión."))
            }
        }
    }
}
