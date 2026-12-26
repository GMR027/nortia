package com.nortia.app

import androidx.lifecycle.viewModelScope
import com.nortia.app.data.ApiClient
import com.nortia.app.data.ApiException
import com.nortia.app.data.AppConfig
import com.nortia.app.data.JunctionSettings
import com.nortia.app.data.MapColorProfile
import com.nortia.app.data.MapColorProfiles
import com.nortia.app.data.MarkerAssets
import com.nortia.app.data.MarkerSizing
import com.nortia.app.data.OfflineQueue
import com.nortia.app.data.UserSession
import com.nortia.app.data.VehicleProfile
import com.nortia.app.i18n.AppLocale
import com.nortia.app.i18n.Strings
import com.nortia.app.service.NavigationForegroundService
import com.nortia.app.update.UpdateManager
import com.nortia.app.worker.NotificationWorker
import com.nortia.app.worker.SyncWorker
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.time.Instant
import java.util.UUID

// ── Preferencias y sincronización ───────────────────────────────────────

internal fun NortiaViewModel.backendStyleId(local: String): String = when (local) {
    "dark" -> "dark"
    "satellite" -> "satellite"
    else -> "mercedes"
}

internal fun NortiaViewModel.localStyleId(server: String?): String? = when (server) {
    "mercedes", "auto" -> "mercedes2013"
    "dark" -> "dark"
    "satellite" -> "satellite"
    else -> null
}

internal fun NortiaViewModel.refreshMapStyle() {
    applyMapStyle(map())
}

internal fun NortiaViewModel.activeColorProfile(): MapColorProfile? {
    val id = activeMapColorProfileId.value ?: return null
    return mapColorProfiles.value.firstOrNull { it.id == id }
}

internal fun NortiaViewModel.persistColorProfiles(push: Boolean = true) {
    val profiles = mapColorProfiles.value.take(MapColorProfiles.MAX_PROFILES)
    mapColorProfiles.value = profiles
    store.mapColorProfilesJson = MapColorProfile.listToJson(profiles).toString()
    store.mapColorProfileId = activeMapColorProfileId.value
    if (push) {
        val patch = JSONObject()
            .put("map_color_profiles", MapColorProfile.listToJson(profiles))
            .put("map_color_profile_id", activeMapColorProfileId.value ?: JSONObject.NULL)
        pushSettingsPatch(patch)
    }
}

internal fun NortiaViewModel.syncPendingCount() {
    try {
        pendingSyncCount.value = OfflineQueue.pendingCount(app)
        lastSyncError.value = OfflineQueue.lastError(app)
        syncPlaceMarkerMapData()
    } catch (_: Exception) {
    }
}

internal fun NortiaViewModel.pushSettingsPatch(patch: JSONObject) {
    val current = session.value ?: return
    viewModelScope.launch {
        try {
            ApiClient.updateUserSettings(current.accessToken, current.userId, patch)
        } catch (e: Exception) {
            if (isNetworkFailure(e)) {
                OfflineQueue.enqueue(app, "settings_update", patch)
                SyncWorker.schedule(app)
                syncPendingCount()
            } else {
                say("El ajuste se guardó en este dispositivo, pero no en tu cuenta.")
            }
        }
    }
}

internal fun NortiaViewModel.pushMarkerToMap() {
    val map = map() ?: return
    map.setMarkerSettings(markerSettings.value, markerLocalFile.value, mapMarkerSize.value)
    map.setReduceMotion(a11yReduceMotion.value)
    map.setMap3DImmersive(map3DImmersive.value)
}

internal suspend fun NortiaViewModel.downloadFile(url: String, target: File): Boolean = withContext(Dispatchers.IO) {
    try {
        val connection = java.net.URL(url).openConnection()
        connection.connectTimeout = 15_000
        connection.readTimeout = 20_000
        connection.setRequestProperty("User-Agent", "NortiaAndroid/${AppConfig.APP_VERSION_NAME}")
        connection.getInputStream().use { input ->
            target.outputStream().use { output -> input.copyTo(output) }
        }
        target.length() > 0
    } catch (_: Exception) {
        try { target.delete() } catch (_: Exception) {}
        false
    }
}

internal suspend fun NortiaViewModel.applyServerSettings(current: UserSession) {
    val markerAtStart = markerSettings.value
    val markerLocalFileAtStart = markerLocalFile.value
    val mapMarkerSizeAtStart = mapMarkerSize.value
    val pendingSettings = try {
        OfflineQueue.load(app).filter { it.type == "settings_update" }.map { it.payload }
    } catch (_: Exception) {
        emptyList()
    }
    val settings = try {
        // Lo cambiado sin conexión aún no llegó al servidor y manda sobre lo suyo.
        ApiClient.fetchUserSettings(current.accessToken, current.userId, pendingSettings)
    } catch (_: Exception) {
        return
    }
    settings.locale?.takeIf { it.isNotBlank() }?.let { raw ->
        val normalized = AppLocale.normalize(raw)
        if (normalized != store.language && store.hasStoredLanguage()) {
            // La preferencia guardada en la cuenta manda al iniciar sesión.
        }
        store.language = normalized
        AppLocale.current = normalized
        language.value = normalized
        NotificationWorker.ensureChannel(app)
        NavigationForegroundService.ensureChannel(app)
        UpdateManager.ensureChannel(app)
    }
    settings.twoFactorMethod?.let { store.twoFactorMethod = it }
    localStyleId(settings.mapStyle)?.let { mapped ->
        if (mapped != mapStyle.value) {
            mapStyle.value = mapped
            store.mapStyle = mapped
        }
    }
    settings.mapColorProfiles?.let { remoteProfiles ->
        val normalized = remoteProfiles.map { it.normalized() }.take(MapColorProfiles.MAX_PROFILES)
        mapColorProfiles.value = normalized
        store.mapColorProfilesJson = MapColorProfile.listToJson(normalized).toString()
    }
    if (settings.mapColorProfileIdPresent) {
        val active = settings.mapColorProfileId?.takeIf { id -> mapColorProfiles.value.any { it.id == id } }
        activeMapColorProfileId.value = active
        store.mapColorProfileId = active
    }
    activeColorProfile()?.let { profile ->
        val baseAsset = baseAssetForProfile(profile)
        if (baseAsset != mapStyle.value) {
            mapStyle.value = baseAsset
            store.mapStyle = baseAsset
        }
    }
    applyMapStyle(map())
    settings.map3d?.let {
        store.is3D = it
        is3D.value = it
        map()?.set3D(it)
    }
    settings.map3dImmersive?.let {
        store.map3DImmersive = it
        map3DImmersive.value = it
        map()?.setMap3DImmersive(it)
    }
    settings.junction?.let { j ->
        junctionSettings.value = j.copy(
            mode = if (j.mode in listOf("split", "fullscreen", "off")) j.mode else "split",
            layout = if (j.layout in listOf("auto", "top_bottom", "side_by_side")) j.layout else "auto",
            trigger = if (j.trigger in listOf("all_maneuvers", "complex_only", "manual")) j.trigger else "all_maneuvers",
            distanceM = j.distanceM.coerceIn(JunctionSettings.MIN_DISTANCE_M, JunctionSettings.MAX_DISTANCE_M),
            duration = if (j.duration in listOf("until_passed", "3s", "5s")) j.duration else "until_passed",
        )
        store.junctionMode = junctionSettings.value.mode
        store.junctionLayout = junctionSettings.value.layout
        store.junctionTrigger = junctionSettings.value.trigger
        store.junctionDistanceM = junctionSettings.value.distanceM
        store.junctionDuration = junctionSettings.value.duration
    }
    val markerChangedLocally =
        markerSettings.value != markerAtStart || markerLocalFile.value != markerLocalFileAtStart
    val markerWritePending = pendingSettings.any {
        it.has("marker_preset") ||
            it.has("marker_scale") ||
            it.has("marker_anchor") ||
            it.has("marker_rotation") ||
            it.has("marker_custom_path")
    }
    if (!markerChangedLocally && !markerWritePending) {
        settings.marker?.let { m ->
            val validPresets = MarkerAssets.presets.map { it.first }.toSet()
            val preset = if (m.preset in validPresets) m.preset else "arrow_red"
            val anchored = if (m.anchor in listOf("center", "top", "bottom")) m.anchor else "center"
            val normalized = m.copy(
                preset = preset,
                anchor = anchored,
                scale = MarkerSizing.normalizeMarkerScale(m.scale),
                customPath = m.customPath?.takeIf { it.isNotBlank() },
            )
            val needsLocal = !normalized.customPath.isNullOrBlank() &&
                (markerLocalFile.value == null || !File(markerLocalFile.value!!).exists())
            var local = markerLocalFile.value
            var remote = markerRemoteUrl.value
            if (needsLocal) {
                val path = normalized.customPath
                val signed = ApiClient.signedMarkerUrl(current.accessToken, path)
                if (!signed.isNullOrBlank()) {
                    remote = signed
                    val dir = File(app.filesDir, "markers").apply { mkdirs() }
                    val target = File(dir, "remote-${path.hashCode().toUInt().toString(16)}.png")
                    if (downloadFile(signed, target)) {
                        local = target.absolutePath
                        store.markerLocalFile = local
                    }
                }
            }
            store.markerPreset = normalized.preset
            store.markerAnchor = normalized.anchor
            store.markerScale = normalized.scale
            store.markerRotation = normalized.rotation
            store.markerCustomPath = normalized.customPath
            if (remote != markerRemoteUrl.value) {
                store.markerCustomUrl = remote
                markerRemoteUrl.value = remote
            }
            markerLocalFile.value = local
            markerSettings.value = normalized
            pushMarkerToMap()
        }
    }
    val mapMarkerSizeChangedLocally = mapMarkerSize.value != mapMarkerSizeAtStart
    val mapMarkerSizeWritePending = pendingSettings.any { it.has("map_marker_size") }
    if (!mapMarkerSizeChangedLocally && !mapMarkerSizeWritePending) {
        settings.mapMarkerSize?.let { remoteSize ->
            val normalized = MarkerSizing.normalizeMapMarkerSize(remoteSize)
            if (mapMarkerSize.value != normalized) {
                mapMarkerSize.value = normalized
                store.mapMarkerSize = normalized
                pushMarkerToMap()
            }
        }
    }
    settings.voice?.let { v ->
        var locale = if (v.locale in listOf("es_MX", "es_ES", "en_US")) v.locale else "es_MX"
        if (!store.hasStoredVoiceLocale() && store.language == "en" && locale == "es_MX") {
            locale = "en_US"
        }
        val normalized = v.copy(locale = locale, rate = v.rate.coerceIn(0.7f, 1.3f), volume = v.volume.coerceIn(0f, 1f))
        if (store.hasStoredVoiceLocale() || locale == v.locale) store.voiceLocale = normalized.locale
        store.voiceRate = normalized.rate
        store.voiceVolume = normalized.volume
        voiceSettings.value = normalized
    }
    settings.vehicle?.let { v ->
        store.truckHeightM = v.truckHeightM
        store.truckWeightT = v.truckWeightT
        store.truckWidthM = v.truckWidthM
        store.truckLengthM = v.truckLengthM
        store.ebikeRangeKm = v.ebikeRangeKm
        vehicleProfile.value = v
    }
    settings.a11yTextLarge?.let {
        store.a11yTextLarge = it
        a11yTextLarge.value = it
    }
    settings.a11yHighContrast?.let {
        store.a11yHighContrast = it
        a11yHighContrast.value = it
    }
    settings.a11yReduceMotion?.let {
        store.a11yReduceMotion = it
        a11yReduceMotion.value = it
        map()?.setReduceMotion(it)
    }
    settings.locationConsent?.let {
        store.locationConsent = it
        locationConsent.value = it
    }
    settings.notificationsEnabled?.let {
        store.notificationsEnabled = it
        notificationsEnabled.value = it
        if (it) NotificationWorker.schedule(app) else NotificationWorker.cancel(app)
    }
}

fun NortiaViewModel.setLanguage(value: String) {
    val normalized = AppLocale.normalize(value)
    if (normalized == store.language) return
    val hadExplicitVoice = store.hasStoredVoiceLocale()
    store.language = normalized
    AppLocale.current = normalized
    language.value = normalized
    if (!hadExplicitVoice) {
        voiceSettings.value = voiceSettings.value.copy(
            locale = if (normalized == "en") "en_US" else "es_MX",
        )
    }
    NotificationWorker.ensureChannel(app)
    NavigationForegroundService.ensureChannel(app)
    UpdateManager.ensureChannel(app)
    pushSettingsPatch(JSONObject().put("locale", normalized))
}

fun NortiaViewModel.setMapStyle(styleId: String) {
    mapStyle.value = styleId
    store.mapStyle = styleId
    activeMapColorProfileId.value = null
    store.mapColorProfileId = null
    applyMapStyle(map())
    pushSettingsPatch(
        JSONObject()
            .put("map_style", backendStyleId(styleId))
            .put("map_color_profile_id", JSONObject.NULL),
    )
}

fun NortiaViewModel.setMapColorProfile(profileId: String?) {
    val profile = profileId?.let { target -> mapColorProfiles.value.firstOrNull { it.id == target } }
    if (profileId != null && profile == null) return
    activeMapColorProfileId.value = profile?.id
    store.mapColorProfileId = profile?.id
    if (profile != null) {
        val baseAsset = baseAssetForProfile(profile)
        mapStyle.value = baseAsset
        store.mapStyle = baseAsset
    }
    applyMapStyle(map())
    pushSettingsPatch(
        JSONObject()
            .put("map_style", backendStyleId(mapStyle.value))
            .put("map_color_profile_id", profile?.id ?: JSONObject.NULL),
    )
}

fun NortiaViewModel.createMapColorProfile(name: String, baseStyle: String): MapColorProfile? {
    if (mapColorProfiles.value.size >= MapColorProfiles.MAX_PROFILES) return null
    val profile = MapColorProfile.newProfile(name, baseStyle).normalized()
    if (profile.name.isEmpty()) return null
    mapColorProfiles.value = mapColorProfiles.value + profile
    persistColorProfiles()
    return profile
}

fun NortiaViewModel.saveMapColorProfile(profile: MapColorProfile): Boolean {
    val normalized = profile.normalized()
    if (normalized.name.isEmpty()) return false
    val current = mapColorProfiles.value
    val exists = current.any { it.id == normalized.id }
    val next = if (exists) {
        current.map { if (it.id == normalized.id) normalized.copy(updatedAt = Instant.now().toString()) else it }
    } else {
        if (current.size >= MapColorProfiles.MAX_PROFILES) return false
        current + normalized
    }
    mapColorProfiles.value = next
    persistColorProfiles()
    if (activeMapColorProfileId.value == normalized.id) applyMapStyle(map())
    return true
}

fun NortiaViewModel.duplicateMapColorProfile(profileId: String): MapColorProfile? {
    if (mapColorProfiles.value.size >= MapColorProfiles.MAX_PROFILES) return null
    val source = mapColorProfiles.value.firstOrNull { it.id == profileId } ?: return null
    val name = Strings.trf("Copia de {0}", source.name).take(60)
    val copy = MapColorProfile.newProfile(name, source.baseStyle).copy(tokens = source.tokens)
    mapColorProfiles.value = mapColorProfiles.value + copy
    persistColorProfiles()
    return copy
}

fun NortiaViewModel.deleteMapColorProfile(profileId: String) {
    val current = mapColorProfiles.value
    if (current.none { it.id == profileId }) return
    mapColorProfiles.value = current.filterNot { it.id == profileId }
    if (activeMapColorProfileId.value == profileId) {
        activeMapColorProfileId.value = null
        store.mapColorProfileId = null
        applyMapStyle(map())
    }
    persistColorProfiles(push = false)
    val patch = JSONObject()
        .put("map_color_profiles", MapColorProfile.listToJson(mapColorProfiles.value))
        .put("map_color_profile_id", activeMapColorProfileId.value ?: JSONObject.NULL)
        .put("map_style", backendStyleId(mapStyle.value))
    pushSettingsPatch(patch)
}

fun NortiaViewModel.toggle3D() {
    is3D.value = !is3D.value
    store.is3D = is3D.value
    map()?.set3D(is3D.value)
    pushSettingsPatch(JSONObject().put("map_3d", is3D.value))
}

fun NortiaViewModel.setMap3DImmersive(enabled: Boolean) {
    map3DImmersive.value = enabled
    store.map3DImmersive = enabled
    map()?.setMap3DImmersive(enabled)
    if (is3D.value) map()?.set3D(true)
    pushSettingsPatch(JSONObject().put("map_3d_immersive", enabled))
}

fun NortiaViewModel.setMapMarkerSize(size: Float) {
    val value = MarkerSizing.normalizeMapMarkerSize(size)
    mapMarkerSize.value = value
    store.mapMarkerSize = value
    pushMarkerToMap()
    mapMarkerSizeSyncJob?.cancel()
    mapMarkerSizeSyncJob = viewModelScope.launch {
        delay(300)
        pushSettingsPatch(JSONObject().put("map_marker_size", value.toDouble()))
    }
}

fun NortiaViewModel.setErrorReportsEnabled(enabled: Boolean) {
    errorReportsEnabled.value = enabled
    store.errorReportsEnabled = enabled
}

fun NortiaViewModel.setLocationConsent(enabled: Boolean) {
    locationConsent.value = enabled
    store.locationConsent = enabled
    if (!enabled) {
        userLocation.value = null
        userHeading.value = null
        areaLabel.value = "Nortia"
        locationCancel?.invoke()
        map()?.setUserLocation(null)
    }
    pushSettingsPatch(JSONObject().put("location_consent", enabled))
}

fun NortiaViewModel.setNotificationsEnabled(enabled: Boolean) {
    notificationsEnabled.value = enabled
    store.notificationsEnabled = enabled
    if (enabled) NotificationWorker.schedule(app) else NotificationWorker.cancel(app)
    pushSettingsPatch(JSONObject().put("notifications_enabled", enabled))
}

fun NortiaViewModel.setJunctionMode(mode: String) {
    if (mode !in listOf("split", "fullscreen", "off")) return
    junctionSettings.value = junctionSettings.value.copy(mode = mode)
    store.junctionMode = mode
    pushSettingsPatch(JSONObject().put("junction_view_mode", mode))
}

fun NortiaViewModel.setJunctionTrigger(trigger: String) {
    if (trigger !in listOf("all_maneuvers", "complex_only", "manual")) return
    junctionSettings.value = junctionSettings.value.copy(trigger = trigger)
    store.junctionTrigger = trigger
    pushSettingsPatch(JSONObject().put("junction_view_trigger", trigger))
}

fun NortiaViewModel.setJunctionDistance(distanceM: Int) {
    val value = distanceM.coerceIn(JunctionSettings.MIN_DISTANCE_M, JunctionSettings.MAX_DISTANCE_M)
    junctionSettings.value = junctionSettings.value.copy(distanceM = value)
    store.junctionDistanceM = value
    pushSettingsPatch(JSONObject().put("junction_view_distance_m", value))
}

fun NortiaViewModel.setJunctionDuration(duration: String) {
    if (duration !in listOf("until_passed", "3s", "5s")) return
    junctionSettings.value = junctionSettings.value.copy(duration = duration)
    store.junctionDuration = duration
    pushSettingsPatch(JSONObject().put("junction_view_duration", duration))
}

fun NortiaViewModel.setMarkerPreset(preset: String) {
    if (MarkerAssets.presets.none { it.first == preset }) return
    if (preset == "custom_png" && markerLocalFile.value == null && markerSettings.value.customPath == null) {
        say("Elige un archivo PNG personalizado primero.")
        return
    }
    store.markerPreset = preset
    markerSettings.value = markerSettings.value.copy(preset = preset)
    pushMarkerToMap()
    pushSettingsPatch(JSONObject().put("marker_preset", preset))
}

fun NortiaViewModel.setMarkerAnchor(anchor: String) {
    if (anchor !in listOf("center", "top", "bottom")) return
    store.markerAnchor = anchor
    markerSettings.value = markerSettings.value.copy(anchor = anchor)
    pushMarkerToMap()
    pushSettingsPatch(JSONObject().put("marker_anchor", anchor))
}

fun NortiaViewModel.setMarkerScale(scale: Float) {
    val value = MarkerSizing.normalizeMarkerScale(scale)
    store.markerScale = value
    markerSettings.value = markerSettings.value.copy(scale = value)
    pushMarkerToMap()
    markerScaleSyncJob?.cancel()
    markerScaleSyncJob = viewModelScope.launch {
        delay(300)
        pushSettingsPatch(JSONObject().put("marker_scale", value.toDouble()))
    }
}

fun NortiaViewModel.setMarkerRotation(enabled: Boolean) {
    store.markerRotation = enabled
    markerSettings.value = markerSettings.value.copy(rotation = enabled)
    pushMarkerToMap()
    pushSettingsPatch(JSONObject().put("marker_rotation", enabled))
}

fun NortiaViewModel.saveCustomMarker(originalBytes: ByteArray) {
    if (originalBytes.isEmpty()) {
        say("No pudimos leer la imagen.")
        return
    }
    if (originalBytes.size > 2 * 1024 * 1024) {
        say("La imagen supera los 2 MB permitidos.")
        return
    }
    val current = session.value
    markerBusy.value = true
    viewModelScope.launch {
        try {
            val prepared = withContext(Dispatchers.IO) {
                val bounds = android.graphics.BitmapFactory.Options().apply { inJustDecodeBounds = true }
                android.graphics.BitmapFactory.decodeByteArray(originalBytes, 0, originalBytes.size, bounds)
                if (bounds.outWidth < 64 || bounds.outHeight < 64) {
                    throw ApiException(Strings.tr("La imagen debe medir al menos 64 × 64 píxeles."))
                }
                val decoded = android.graphics.BitmapFactory.decodeByteArray(originalBytes, 0, originalBytes.size)
                    ?: throw ApiException(Strings.tr("No pudimos decodificar la imagen."))
                val maxSide = maxOf(decoded.width, decoded.height)
                val scaled = if (maxSide > 256) {
                    val ratio = 256f / maxSide
                    android.graphics.Bitmap.createScaledBitmap(
                        decoded,
                        (decoded.width * ratio).toInt().coerceAtLeast(1),
                        (decoded.height * ratio).toInt().coerceAtLeast(1),
                        true,
                    ).also { if (it !== decoded) decoded.recycle() }
                } else decoded
                val out = java.io.ByteArrayOutputStream()
                scaled.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, out)
                if (scaled !== decoded) scaled.recycle()
                decoded.recycle()
                out.toByteArray()
            }
            val dir = File(app.filesDir, "markers").apply { mkdirs() }
            val oldLocal = markerLocalFile.value
            val localFile = File(dir, "custom-${System.currentTimeMillis()}.png")
            localFile.writeBytes(prepared)
            if (!oldLocal.isNullOrBlank() && oldLocal != localFile.absolutePath) {
                runCatching { File(oldLocal).delete() }
            }
            store.markerLocalFile = localFile.absolutePath
            store.markerPreset = "custom_png"
            markerLocalFile.value = localFile.absolutePath
            markerSettings.value = markerSettings.value.copy(preset = "custom_png")
            pushMarkerToMap()

            if (current != null) {
                val oldRemote = store.markerCustomPath
                val remotePath = "${current.userId}/marker-${UUID.randomUUID()}.png"
                try {
                    ApiClient.uploadMarkerImage(current.accessToken, remotePath, prepared, "image/png")
                    store.markerCustomPath = remotePath
                    markerSettings.value = markerSettings.value.copy(customPath = remotePath)
                    val url = ApiClient.signedMarkerUrl(current.accessToken, remotePath)
                    if (url != null) {
                        store.markerCustomUrl = url
                        markerRemoteUrl.value = url
                    }
                    ApiClient.updateUserSettings(
                        current.accessToken,
                        current.userId,
                        JSONObject().put("marker_preset", "custom_png").put("marker_custom_path", remotePath),
                    )
                    if (!oldRemote.isNullOrBlank() && oldRemote != remotePath) {
                        runCatching { ApiClient.deleteMarkerImage(current.accessToken, oldRemote) }
                    }
                    say("Marcador personalizado guardado.")
                } catch (e: Exception) {
                    if (isNetworkFailure(e)) {
                        pushSettingsPatch(
                            JSONObject().put("marker_preset", "custom_png").put("marker_custom_path", remotePath),
                        )
                        say("Marcador guardado en este dispositivo; se sincronizará al recuperar señal.")
                    } else {
                        say((e as? ApiException)?.message ?: Strings.tr("Marcador guardado solo en este dispositivo."))
                    }
                }
            } else {
                say("Marcador personalizado guardado.")
            }
        } catch (e: Exception) {
            say((e as? ApiException)?.message ?: Strings.tr("No pudimos preparar la imagen del marcador."))
        } finally {
            markerBusy.value = false
        }
    }
}

fun NortiaViewModel.removeCustomMarker() {
    val current = session.value
    val oldLocal = markerLocalFile.value
    val oldRemote = store.markerCustomPath
    if (!oldLocal.isNullOrBlank()) runCatching { File(oldLocal).delete() }
    store.removeMarkerCustom()
    store.markerPreset = "arrow_red"
    markerLocalFile.value = null
    markerRemoteUrl.value = null
    markerSettings.value = markerSettings.value.copy(preset = "arrow_red", customPath = null)
    pushMarkerToMap()
    pushSettingsPatch(
        JSONObject().put("marker_preset", "arrow_red").put("marker_custom_path", JSONObject.NULL),
    )
    if (current != null && !oldRemote.isNullOrBlank()) {
        viewModelScope.launch {
            runCatching { ApiClient.deleteMarkerImage(current.accessToken, oldRemote) }
        }
    }
    if (oldRemote != null || oldLocal != null) say("Marcador personalizado eliminado.")
}

fun NortiaViewModel.setVoiceMuted(muted: Boolean) {
    voiceMuted.value = muted
    store.voiceMuted = muted
}

fun NortiaViewModel.setVoiceLocale(locale: String) {
    if (locale !in listOf("es_MX", "es_ES", "en_US")) return
    store.voiceLocale = locale
    voiceSettings.value = voiceSettings.value.copy(locale = locale)
    pushSettingsPatch(JSONObject().put("voice_locale", locale))
}

fun NortiaViewModel.setVoiceRate(rate: Float) {
    val value = rate.coerceIn(0.7f, 1.3f)
    store.voiceRate = value
    voiceSettings.value = voiceSettings.value.copy(rate = value)
    pushSettingsPatch(JSONObject().put("voice_rate", value.toDouble()))
}

fun NortiaViewModel.setVoiceVolume(volume: Float) {
    val value = volume.coerceIn(0f, 1f)
    store.voiceVolume = value
    voiceSettings.value = voiceSettings.value.copy(volume = value)
    pushSettingsPatch(JSONObject().put("voice_volume", value.toDouble()))
}

fun NortiaViewModel.setTtsEngine(engine: String?) {
    store.ttsEngine = engine
    ttsEngine.value = engine
}

fun NortiaViewModel.saveVehicleProfile(
    truckHeightM: Double?,
    truckWeightT: Double?,
    truckWidthM: Double?,
    truckLengthM: Double?,
    ebikeRangeKm: Double?,
) {
    val invalid = listOf(
        truckHeightM to 6.0,
        truckWeightT to 100.0,
        truckWidthM to 5.0,
        truckLengthM to 30.0,
        ebikeRangeKm to 500.0,
    ).any { (value, max) -> value != null && (!value.isFinite() || value <= 0 || value > max) }
    if (invalid) {
        say("Revisa las medidas: deben ser positivas y dentro de los límites.")
        return
    }
    val profile = VehicleProfile(truckHeightM, truckWeightT, truckWidthM, truckLengthM, ebikeRangeKm)
    store.truckHeightM = truckHeightM
    store.truckWeightT = truckWeightT
    store.truckWidthM = truckWidthM
    store.truckLengthM = truckLengthM
    store.ebikeRangeKm = ebikeRangeKm
    vehicleProfile.value = profile
    val body = JSONObject()
    val truck = JSONObject()
    truckHeightM?.let { truck.put("heightM", it) }
    truckWeightT?.let { truck.put("weightT", it) }
    truckWidthM?.let { truck.put("widthM", it) }
    truckLengthM?.let { truck.put("lengthM", it) }
    if (truck.length() > 0) body.put("truck", truck)
    ebikeRangeKm?.let { body.put("ebike", JSONObject().put("rangeKm", it)) }
    pushSettingsPatch(JSONObject().put("vehicle_profile", body))
    say("Perfil de vehículo guardado.")
}

fun NortiaViewModel.setA11yTextLarge(enabled: Boolean) {
    a11yTextLarge.value = enabled
    store.a11yTextLarge = enabled
    pushSettingsPatch(JSONObject().put("a11y_text_large", enabled))
}

fun NortiaViewModel.setA11yHighContrast(enabled: Boolean) {
    a11yHighContrast.value = enabled
    store.a11yHighContrast = enabled
    pushSettingsPatch(JSONObject().put("a11y_high_contrast", enabled))
}

fun NortiaViewModel.setA11yReduceMotion(enabled: Boolean) {
    a11yReduceMotion.value = enabled
    store.a11yReduceMotion = enabled
    map()?.setReduceMotion(enabled)
    pushSettingsPatch(JSONObject().put("a11y_reduce_motion", enabled))
}
