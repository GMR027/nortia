package com.nortia.app

import android.app.Application
import android.net.Uri
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.nortia.app.data.ApiClient
import com.nortia.app.data.ApiException
import com.nortia.app.data.AppConfig
import com.nortia.app.data.AppNotification
import com.nortia.app.data.AppUpdateInfo
import com.nortia.app.data.AppVersionInfo
import com.nortia.app.data.AuthResult
import com.nortia.app.data.BBox
import com.nortia.app.data.ElevationSample
import com.nortia.app.data.ExportResult
import com.nortia.app.data.FallbackData
import com.nortia.app.data.FinishedRecording
import com.nortia.app.data.GeoPoint
import com.nortia.app.data.GeocodeResult
import com.nortia.app.data.GpxException
import com.nortia.app.data.JunctionSettings
import com.nortia.app.data.LegalDocument
import com.nortia.app.data.LocationHelper
import com.nortia.app.data.MapColorProfile
import com.nortia.app.data.MapColorProfiles
import com.nortia.app.data.MarkerAssets
import com.nortia.app.data.MarkerSettings
import com.nortia.app.data.MarkerSizing
import com.nortia.app.data.MfaEnrollment
import com.nortia.app.data.MfaFactor
import com.nortia.app.data.OfflineMapsManager
import com.nortia.app.data.OfflineQueue
import com.nortia.app.data.OfflineRegion
import com.nortia.app.data.Poi
import com.nortia.app.data.PoiCategory
import com.nortia.app.data.PoiIcons
import com.nortia.app.data.PlaceMarkerImage
import com.nortia.app.data.PlaceMarkerImageCache
import com.nortia.app.data.PlaceMarkerImageException
import com.nortia.app.data.Profile
import com.nortia.app.data.RoutePackCatalogEntry
import com.nortia.app.data.RoutePacksManager
import com.nortia.app.data.RoutePlan
import com.nortia.app.data.SavedPlace
import com.nortia.app.data.SessionInfo
import com.nortia.app.data.SessionStore
import com.nortia.app.data.StorageQuotas
import com.nortia.app.data.StorageUsage
import com.nortia.app.data.Track
import com.nortia.app.data.TrackRecorderStatus
import com.nortia.app.data.TrackWaypoint
import com.nortia.app.data.trackPoints
import com.nortia.app.data.trackRouteStops
import com.nortia.app.data.UpdateDownloadState
import com.nortia.app.data.UpdateRules
import com.nortia.app.data.TrackStore
import com.nortia.app.data.UserAccount
import com.nortia.app.data.UserSession
import com.nortia.app.data.UserSettingsSnapshot
import com.nortia.app.data.VehicleProfile
import com.nortia.app.data.VersionSettings
import com.nortia.app.data.VoiceSettings
import com.nortia.app.data.buildNavigationRoute
import com.nortia.app.data.optStringOrNull
import com.nortia.app.data.exportGpx
import com.nortia.app.data.parseGpx
import com.nortia.app.data.trackEwkt
import com.nortia.app.i18n.AppLocale
import com.nortia.app.i18n.Strings
import com.nortia.app.map.MapController
import com.nortia.app.service.NavigationForegroundService
import com.nortia.app.service.TrackRecordingService
import com.nortia.app.service.UpdateDownloadService
import com.nortia.app.update.UpdateManager
import com.nortia.app.worker.NotificationWorker
import com.nortia.app.worker.SyncWorker
import com.nortia.app.worker.UpdateCheckWorker
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.time.Instant
import java.util.UUID

sealed interface AppScreen {
    data object Map : AppScreen
    data object Login : AppScreen
    data object Register : AppScreen
    data object Verify : AppScreen
    data object Onboarding : AppScreen
    data object Places : AppScreen
    data class PlaceMarkers(val fromSettings: Boolean = false) : AppScreen
    data class PlaceDetail(val placeId: String) : AppScreen
    data class PlaceForm(
        val placeId: String? = null,
        val latitude: Double? = null,
        val longitude: Double? = null,
        val initialName: String? = null,
        val initialAddress: String? = null,
        val initialCategorySlug: String? = null,
        val fromPlaces: Boolean = false,
    ) : AppScreen
    data object RoutePlanner : AppScreen
    data object Navigation : AppScreen
    data object Settings : AppScreen
    data object Mfa : AppScreen
    data object Tracks : AppScreen
    data object TrackRecord : AppScreen
    data class TrackDetail(val trackId: String) : AppScreen
    data object OfflineMaps : AppScreen
    data object RoutePacks : AppScreen
    data object Security : AppScreen
    data object SettingsManeuver : AppScreen
    data object SettingsMap3D : AppScreen
    data object SettingsMapProfiles : AppScreen
    data class SettingsMapProfileEditor(val profileId: String? = null) : AppScreen
    data object SettingsMarker : AppScreen
    data object SettingsVehicle : AppScreen
    data object SettingsVoice : AppScreen
    data object SettingsAccessibility : AppScreen
    data object SettingsStorage : AppScreen
    data object SettingsAbout : AppScreen
    data object WhatsNew : AppScreen
    data object Legal : AppScreen
    data object DangerZone : AppScreen
}

data class RecordingUiState(
    val status: TrackRecorderStatus = TrackRecorderStatus.IDLE,
    val points: Int = 0,
    val distanceM: Double = 0.0,
    val elapsedS: Int = 0,
    val ascentM: Double = 0.0,
    val elevation: Double? = null,
    val gpsMode: String = "high",
    val waypoints: List<TrackWaypoint> = emptyList(),
    val recovered: Boolean = false,
)

class NortiaViewModel(application: Application) : AndroidViewModel(application) {
    private val app = application
    val store = SessionStore(application)

    val language = MutableStateFlow(store.language)
    val screen = MutableStateFlow<AppScreen>(AppScreen.Map)
    val session = MutableStateFlow<UserSession?>(store.loadSession())
    val profile = MutableStateFlow<Profile?>(null)
    val authLoading = MutableStateFlow(false)
    val authError = MutableStateFlow<String?>(null)
    val pendingEmail = MutableStateFlow("")

    val mapStyle = MutableStateFlow(store.mapStyle)
    private val initialColorProfiles = MapColorProfile.listFromJson(store.mapColorProfilesJson)
    val mapColorProfiles = MutableStateFlow(initialColorProfiles)
    val activeMapColorProfileId = MutableStateFlow(
        store.mapColorProfileId?.takeIf { id -> initialColorProfiles.any { it.id == id } },
    )
    val is3D = MutableStateFlow(store.is3D)
    val map3DImmersive = MutableStateFlow(store.map3DImmersive)
    val mapMarkerSize = MutableStateFlow(MarkerSizing.normalizeMapMarkerSize(store.mapMarkerSize))
    val locationConsent = MutableStateFlow(store.locationConsent)
    val notificationsEnabled = MutableStateFlow(store.notificationsEnabled)
    val userLocation = MutableStateFlow<GeoPoint?>(null)
    val userHeading = MutableStateFlow<Double?>(null)
    val locationLoading = MutableStateFlow(false)
    val areaLabel = MutableStateFlow("Nortia")
    val mapBounds = MutableStateFlow<BBox?>(null)

    // Ajustes avanzados
    val junctionSettings = MutableStateFlow(
        JunctionSettings(
            mode = store.junctionMode,
            layout = store.junctionLayout,
            trigger = store.junctionTrigger,
            distanceM = store.junctionDistanceM,
            duration = store.junctionDuration,
        ),
    )
    val markerSettings = MutableStateFlow(
        MarkerSettings(
            preset = store.markerPreset,
            customPath = store.markerCustomPath,
            anchor = store.markerAnchor,
            scale = MarkerSizing.normalizeMarkerScale(store.markerScale),
            rotation = store.markerRotation,
        ),
    )
    val markerLocalFile = MutableStateFlow<String?>(store.markerLocalFile)
    val markerRemoteUrl = MutableStateFlow<String?>(store.markerCustomUrl)
    val markerBusy = MutableStateFlow(false)
    val voiceSettings = MutableStateFlow(
        VoiceSettings(
            locale = store.voiceLocale,
            volume = store.voiceVolume,
            rate = store.voiceRate,
        ),
    )
    val voiceMuted = MutableStateFlow(store.voiceMuted)
    val ttsEngine = MutableStateFlow<String?>(store.ttsEngine)
    val vehicleProfile = MutableStateFlow(
        VehicleProfile(
            truckHeightM = store.truckHeightM,
            truckWeightT = store.truckWeightT,
            truckWidthM = store.truckWidthM,
            truckLengthM = store.truckLengthM,
            ebikeRangeKm = store.ebikeRangeKm,
        ),
    )
    val a11yTextLarge = MutableStateFlow(store.a11yTextLarge)
    val a11yHighContrast = MutableStateFlow(store.a11yHighContrast)
    val a11yReduceMotion = MutableStateFlow(store.a11yReduceMotion)
    val pendingSyncCount = MutableStateFlow(OfflineQueue.pendingCount(app))
    val lastSyncError = MutableStateFlow<String?>(OfflineQueue.lastError(app))

    // Seguridad / MFA
    val account = MutableStateFlow<UserAccount?>(null)
    val pendingMfaSession = MutableStateFlow<UserSession?>(null)
    val mfaFactors = MutableStateFlow<List<MfaFactor>>(emptyList())
    val mfaEnrollment = MutableStateFlow<MfaEnrollment?>(null)
    val securityLoading = MutableStateFlow(false)
    val securityError = MutableStateFlow<String?>(null)
    val securityNotice = MutableStateFlow<String?>(null)
    val recoveryStatus = MutableStateFlow<Pair<Int, Int>?>(null)
    val recoveryCodes = MutableStateFlow<List<String>>(emptyList())
    val sessions = MutableStateFlow<List<SessionInfo>>(emptyList())

    // Recorridos
    val tracks = MutableStateFlow<List<Track>>(emptyList())
    val tracksLoading = MutableStateFlow(false)
    val tracksError = MutableStateFlow<String?>(null)
    val recordingState = MutableStateFlow(RecordingUiState())
    val recordingName = MutableStateFlow("")
    val recordingMode = MutableStateFlow("walk")
    val lastRecordedTrackId = MutableStateFlow<String?>(null)
    val mapTracksVisible = MutableStateFlow(true)
    val selectedMapTrackId = MutableStateFlow<String?>(null)

    // Mapas sin conexión
    val offlineRegions = MutableStateFlow<List<OfflineRegion>>(emptyList())
    val offlineLoading = MutableStateFlow(false)
    val offlineError = MutableStateFlow<String?>(null)
    val offlineLocal = OfflineMapsManager.states

    // Rutas sin conexión (paquetes Valhalla)
    val routePackCatalog = MutableStateFlow(RoutePacksManager.cachedCatalog())
    val routePackCatalogLoading = MutableStateFlow(false)
    val routePackCatalogError = MutableStateFlow<String?>(null)
    val routePackInstalled = RoutePacksManager.installed
    val routePackDownload = RoutePacksManager.downloadState
    private var routePackJob: Job? = null

    // Legal / versiones / almacenamiento
    val legalDocuments = MutableStateFlow<List<LegalDocument>>(emptyList())
    val legalMissing = MutableStateFlow<List<LegalDocument>>(emptyList())
    val legalLoading = MutableStateFlow(false)
    val legalError = MutableStateFlow<String?>(null)
    val legalBusy = MutableStateFlow(false)
    val appVersions = MutableStateFlow<List<AppVersionInfo>>(emptyList())
    val versionSettings = MutableStateFlow<VersionSettings?>(null)
    val availableUpdate = MutableStateFlow<AppUpdateInfo?>(null)
    val updateRequired = MutableStateFlow(false)
    val showUpdateDialog = MutableStateFlow(false)
    val updateChecking = MutableStateFlow(false)
    val updateCheckError = MutableStateFlow<String?>(null)
    val latestVersionNotice = MutableStateFlow<AppVersionInfo?>(null)
    val storageUsage = MutableStateFlow<StorageUsage?>(null)
    val storageQuotas = MutableStateFlow<StorageQuotas?>(null)
    val storageLoading = MutableStateFlow(false)
    val storageError = MutableStateFlow<String?>(null)
    val accountExportUrl = MutableStateFlow<String?>(null)
    val accountBusy = MutableStateFlow(false)
    val accountError = MutableStateFlow<String?>(null)

    val searchQuery = MutableStateFlow("")
    val searchResults = MutableStateFlow<List<GeocodeResult>>(emptyList())
    val searchLoading = MutableStateFlow(false)
    val searchError = MutableStateFlow<String?>(null)
    val selectedResult = MutableStateFlow<GeocodeResult?>(null)
    val selectedPoint = MutableStateFlow<GeoPoint?>(null)
    val selectedPoi = MutableStateFlow<Poi?>(null)

    val categories = MutableStateFlow(FallbackData.categories)
    val personalPlaceMarkers = MutableStateFlow<List<PoiCategory>>(emptyList())
    val personalPlaceMarkersLoading = MutableStateFlow(false)
    val personalPlaceMarkersError = MutableStateFlow<String?>(null)
    val placeMarkerImageModels = MutableStateFlow<Map<String, Any>>(emptyMap())
    val placeMarkerImageFiles = MutableStateFlow<Map<String, File>>(emptyMap())
    val placeMarkerBusy = MutableStateFlow(false)
    val activeCategories = MutableStateFlow(setOf("gas_station", "hospital"))
    val pois = MutableStateFlow<List<Poi>>(emptyList())
    val poiLoading = MutableStateFlow(false)
    val poiError = MutableStateFlow<String?>(null)

    val savedPlaces = MutableStateFlow<List<SavedPlace>>(emptyList())
    val savedPlacesLoading = MutableStateFlow(false)
    val savedPlacesError = MutableStateFlow<String?>(null)
    val photoUrls = MutableStateFlow<Map<String, String>>(emptyMap())
    val photoUploading = MutableStateFlow(false)

    val route = MutableStateFlow<RoutePlan?>(null)
    val routeLoading = MutableStateFlow(false)
    val routeError = MutableStateFlow<String?>(null)
    val routeMode = MutableStateFlow("car")

    val routeOrigin = MutableStateFlow(GeocodeResult("center", "La Paz, Baja California Sur", null, AppConfig.INITIAL_LAT, AppConfig.INITIAL_LNG, "city"))
    val routeDestination = MutableStateFlow<GeocodeResult?>(null)
    val routeStops = MutableStateFlow<List<GeocodeResult>>(emptyList())
    val plannerQuery = MutableStateFlow("")
    val plannerResults = MutableStateFlow<List<GeocodeResult>>(emptyList())
    val plannerSearchLoading = MutableStateFlow(false)
    val plannerSearchError = MutableStateFlow<String?>(null)

    val notifications = MutableStateFlow<List<AppNotification>>(emptyList())
    val notificationsLoading = MutableStateFlow(false)
    val notificationsError = MutableStateFlow<String?>(null)

    val message = MutableStateFlow<String?>(null)

    private var controller: MapController? = null
    private var searchJob: Job? = null
    private var plannerSearchJob: Job? = null
    private var poiJob: Job? = null
    private var locationCancel: (() -> Unit)? = null
    private var lastBounds: BBox? = null
    private var settingsSyncJob: Job? = null
    private var markerScaleSyncJob: Job? = null
    private var mapMarkerSizeSyncJob: Job? = null
    private var updateCheckJob: Job? = null
    private var legalReturnScreen: AppScreen? = null
    private var recoveryAnnounced = false
    private val syncedOfflineStatus = HashMap<String, String>()
    private val markerImageRequests = mutableSetOf<String>()

    init {
        AppLocale.current = store.language
        language.value = AppLocale.current
        OfflineMapsManager.init(app)
        RoutePacksManager.init(app)
        routePackCatalog.value = RoutePacksManager.cachedCatalog()
        viewModelScope.launch {
            val token = session.value?.accessToken
            val remote = try {
                ApiClient.fetchCategories(token)
            } catch (_: Exception) {
                emptyList()
            }
            if (remote.isNotEmpty()) {
                categories.value = remote
                saveCategoriesCache(remote)
            } else {
                val cached = loadCategoriesCache()
                if (cached.isNotEmpty()) categories.value = cached
            }
            syncPlaceMarkerMapData()
        }
        viewModelScope.launch {
            OfflineMapsManager.states.collectLatest { states ->
                syncOfflineStatuses(states)
            }
        }
        TrackRecordingService.restoreFromDisk(app)
        TrackRecordingService.consumeFinished(app)?.let { handleFinishedRecording(it) }
        viewModelScope.launch {
            TrackRecordingService.state.collect { snapshot ->
                recordingState.value = RecordingUiState(
                    status = snapshot.status,
                    points = snapshot.points,
                    distanceM = snapshot.distanceM,
                    elapsedS = snapshot.elapsedS,
                    ascentM = snapshot.ascentM,
                    elevation = snapshot.elevation,
                    gpsMode = snapshot.gpsMode,
                    waypoints = snapshot.waypoints,
                    recovered = snapshot.recovered,
                )
                if (snapshot.name.isNotBlank()) recordingName.value = snapshot.name
                if (snapshot.mode in listOf("walk", "bike", "car", "truck", "ebike")) {
                    recordingMode.value = snapshot.mode
                }
                if (
                    snapshot.recovered &&
                    snapshot.status == TrackRecorderStatus.PAUSED &&
                    !recoveryAnnounced
                ) {
                    recoveryAnnounced = true
                    say("Recuperamos un recorrido sin terminar. Puedes continuarlo o descartarlo.")
                }
            }
        }
        viewModelScope.launch {
            TrackRecordingService.finished.collect { finished ->
                val pending = TrackRecordingService.consumeFinished(app) ?: finished
                handleFinishedRecording(pending)
            }
        }
        syncPendingCount()
        refreshMapStyle()
        UpdateCheckWorker.schedule(app)
        checkVersionsAndAnnouncements()
        if (session.value != null) {
            restoreSession()
        } else {
            loadLegal()
        }
    }

    private val uuidPattern = Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")

    private fun isValidUuid(value: String?): Boolean = value != null && uuidPattern.matches(value)

    private fun resolveCategoryId(raw: String?): String? {
        if (raw == null) return null
        if (isValidUuid(raw)) return raw
        return allPlaceCategories().firstOrNull { it.id == raw || it.slug == raw }?.id?.takeIf { isValidUuid(it) }
    }

    private fun allPlaceCategories(): List<PoiCategory> = categories.value + personalPlaceMarkers.value

    private fun categoriesCacheFile(): File = File(app.filesDir, "categories_cache.json")

    private fun saveCategoriesCache(list: List<PoiCategory>) {
        try {
            val arr = JSONArray()
            for (cat in list) {
                val tags = JSONObject()
                for ((key, values) in cat.osmTags) tags.put(key, JSONArray(values))
                arr.put(
                    JSONObject()
                        .put("id", cat.id)
                        .put("slug", cat.slug)
                        .put("name_es", cat.nameEs)
                        .put("name_en", cat.nameEn)
                        .put("icon", cat.icon)
                        .put("osm_tags", tags)
                        .put("active", cat.active)
                        .put("user_id", cat.userId ?: JSONObject.NULL)
                        .put("image_path", cat.imagePath ?: JSONObject.NULL),
                )
            }
            categoriesCacheFile().writeText(arr.toString())
        } catch (_: Exception) {
        }
    }

    private fun loadCategoriesCache(): List<PoiCategory> {
        return try {
            val file = categoriesCacheFile()
            if (!file.exists()) emptyList() else {
                val arr = JSONArray(file.readText())
                val result = ArrayList<PoiCategory>(arr.length())
                for (i in 0 until arr.length()) {
                    val item = arr.optJSONObject(i) ?: continue
                    val tags = HashMap<String, List<String>>()
                    val osm = item.optJSONObject("osm_tags")
                    if (osm != null) {
                        for (key in osm.keys()) {
                            val values = osm.optJSONArray(key) ?: continue
                            val list = ArrayList<String>()
                            for (j in 0 until values.length()) list.add(values.optString(j))
                            if (list.isNotEmpty()) tags[key] = list
                        }
                    }
                    result.add(
                        PoiCategory(
                            id = item.optString("id"),
                            slug = item.optString("slug"),
                            nameEs = item.optString("name_es"),
                            nameEn = item.optString("name_en"),
                            icon = item.optString("icon"),
                            osmTags = tags,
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

    // ── Marcadores personales de lugares ────────────────────────────────────

    private fun placeMarkersCacheFile(): File = File(app.filesDir, "place_markers_cache.json")

    private fun savePersonalPlaceMarkersCache(list: List<PoiCategory>) {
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
            placeMarkersCacheFile().writeText(arr.toString())
        } catch (_: Exception) {
        }
    }

    private fun loadPersonalPlaceMarkersCache(): List<PoiCategory> {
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

    private fun registerPlaceMarkerImage(path: String, file: File) {
        placeMarkerImageFiles.value = placeMarkerImageFiles.value + (path to file)
        placeMarkerImageModels.value = placeMarkerImageModels.value + (path to file)
    }

    private fun clearPlaceMarkerImage(path: String) {
        placeMarkerImageFiles.value = placeMarkerImageFiles.value - path
        placeMarkerImageModels.value = placeMarkerImageModels.value - path
    }

    private fun pendingPlaceIds(): Set<String> = try {
        OfflineQueue.load(app)
            .filter { it.type == "place_upsert" || it.type == "place_favorite" }
            .mapNotNull { it.payload.optStringOrNull("id") }
            .toSet()
    } catch (_: Exception) {
        emptySet()
    }

    private fun syncPlaceMarkerMapData() {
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
    private fun ensurePlaceMarkerImages(markers: List<PoiCategory>) {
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

    fun loadPersonalPlaceMarkers() {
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

    fun clearPlaceMarkersError() {
        personalPlaceMarkersError.value = null
    }

    private fun placeMarkerErrorMessage(e: Exception, fallbackKey: String): String =
        (e as? ApiException)?.message?.takeIf { it.isNotBlank() } ?: Strings.tr(fallbackKey)

    fun createPlaceMarker(
        name: String,
        icon: String,
        imageBytes: ByteArray?,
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
        if (personalPlaceMarkers.value.size >= PlaceMarkerImage.MAX_MARKERS) {
            onDone(Strings.tr("Puedes crear hasta 50 marcadores personales."), null)
            return
        }
        if (placeMarkerBusy.value) return
        placeMarkerBusy.value = true
        viewModelScope.launch {
            var uploadedPath: String? = null
            try {
                val prepared = imageBytes?.let { withContext(Dispatchers.IO) { PlaceMarkerImage.prepare(it) } }
                val id = UUID.randomUUID().toString()
                val normalizedIcon = PoiIcons.normalize(icon)
                if (prepared != null) {
                    val path = "${current.userId}/place-markers/$id-${UUID.randomUUID()}.png"
                    ApiClient.uploadMarkerImage(current.accessToken, path, prepared, "image/png")
                    uploadedPath = path
                }
                val marker = PoiCategory(
                    id = id,
                    slug = "personal-$id",
                    nameEs = clean,
                    nameEn = clean,
                    icon = normalizedIcon,
                    osmTags = emptyMap(),
                    active = true,
                    userId = current.userId,
                    imagePath = uploadedPath,
                )
                ApiClient.createPlaceMarker(current.accessToken, current.userId, id, clean, normalizedIcon, uploadedPath)
                personalPlaceMarkers.value = personalPlaceMarkers.value.filterNot { it.id == id } + marker
                savePersonalPlaceMarkersCache(personalPlaceMarkers.value)
                if (prepared != null && uploadedPath != null) {
                    PlaceMarkerImageCache.save(app, uploadedPath, prepared)?.let { registerPlaceMarkerImage(uploadedPath, it) }
                }
                ensurePlaceMarkerImages(personalPlaceMarkers.value)
                syncPlaceMarkerMapData()
                say("Marcador guardado.")
                placeMarkerBusy.value = false
                onDone(null, marker)
            } catch (e: CancellationException) {
                placeMarkerBusy.value = false
                throw e
            } catch (e: PlaceMarkerImageException) {
                if (uploadedPath != null) runCatching { ApiClient.deleteMarkerImage(current.accessToken, uploadedPath) }
                placeMarkerBusy.value = false
                onDone(e.message ?: Strings.tr("No pudimos preparar la imagen. Inténtalo de nuevo."), null)
            } catch (e: Exception) {
                if (uploadedPath != null) runCatching { ApiClient.deleteMarkerImage(current.accessToken, uploadedPath) }
                placeMarkerBusy.value = false
                onDone(placeMarkerErrorMessage(e, "No pudimos guardar el marcador. Inténtalo de nuevo."), null)
            }
        }
    }

    fun updatePlaceMarker(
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

    fun deletePlaceMarker(marker: PoiCategory, onDone: (String?) -> Unit = {}) {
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

    private fun restoreSession() {
        val stored = session.value ?: return
        viewModelScope.launch {
            var current = stored
            try {
                val refreshed = ApiClient.refreshSession(stored)
                if (refreshed != null) {
                    store.saveSession(refreshed)
                    session.value = refreshed
                    current = refreshed
                }
            } catch (_: Exception) {
            }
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

    private fun afterLogin(current: UserSession, p: Profile?) {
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

    fun attachMapController(controller: MapController) {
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
            if (this@NortiaViewModel.controller !== controller) return@launch
            val bounds = controller.visibleBounds()
            if (bounds != null) {
                lastBounds = bounds
                mapBounds.value = bounds
                poiJob?.cancel()
                poiJob = viewModelScope.launch { loadPois(bounds) }
            }
        }
    }

    fun detachMapController(controller: MapController) {
        if (this.controller === controller) this.controller = null
    }

    fun consumeMessage() {
        message.value = null
    }

    fun showMessage(text: String) {
        message.value = Strings.tr(text)
    }

    fun mapZoomIn() {
        map()?.zoomIn()
    }

    fun mapZoomOut() {
        map()?.zoomOut()
    }

    private fun say(text: String) {
        message.value = Strings.tr(text)
    }

    private fun map(): MapController? = controller

    // ── Ubicación y área ────────────────────────────────────────────────────

    fun requestLocation(center: Boolean = true) {
        if (!locationConsent.value) {
            areaLabel.value = "Nortia"
            return
        }
        if (!LocationHelper.hasPermission(app)) return
        locationLoading.value = true
        locationCancel?.invoke()
        locationCancel = LocationHelper.getCurrentLocation(app) { location ->
            locationLoading.value = false
            if (location == null) {
                if (areaLabel.value.isEmpty()) areaLabel.value = "Nortia"
                return@getCurrentLocation
            }
            val point = GeoPoint(location.latitude, location.longitude)
            val heading = if (location.hasBearing()) location.bearing.toDouble() else null
            userLocation.value = point
            userHeading.value = heading
            map()?.setUserLocation(point, heading)
            if (center) map()?.centerOnUser(point)
            viewModelScope.launch {
                val area = try {
                    ApiClient.reverseArea(point.lat, point.lng)
                } catch (_: Exception) {
                    null
                }
                if (area != null) areaLabel.value = area.label()
            }
        }
    }

    fun onLocationPermissionDenied() {
        areaLabel.value = "Nortia"
        userLocation.value = null
        userHeading.value = null
        map()?.setUserLocation(null)
    }

    // ── Mapa / búsqueda / POIs ──────────────────────────────────────────────

    private fun onMapClick(point: GeoPoint) {
        selectedPoint.value = point
        selectedPoi.value = null
        selectedResult.value = null
        if (selectedMapTrackId.value != null) {
            selectedMapTrackId.value = null
            map()?.setSelectedTrack(null)
        }
        map()?.setSelectedPoint(point)
        map()?.setSearchResult(null)
    }

    private fun selectPoi(poi: Poi) {
        selectedPoi.value = poi
        selectedPoint.value = null
        selectedResult.value = null
        map()?.setSelectedPoint(null)
        map()?.setSearchResult(null)
        map()?.moveTo(GeoPoint(poi.lat, poi.lng), 15.0)
    }

    fun selectPoiFromList(poi: Poi) = selectPoi(poi)

    fun clearSelection() {
        selectedPoint.value = null
        selectedPoi.value = null
        selectedResult.value = null
        map()?.setSelectedPoint(null)
        map()?.setSearchResult(null)
    }

    fun onSearchQueryChange(query: String) {
        searchQuery.value = query
        searchJob?.cancel()
        searchError.value = null
        val text = query.trim()
        if (text.length < 3) {
            searchResults.value = emptyList()
            searchLoading.value = false
            return
        }
        searchJob = viewModelScope.launch {
            delay(450)
            searchLoading.value = true
            try {
                val results = ApiClient.searchPlaces(text, map()?.visibleBounds())
                searchResults.value = results
                searchError.value = null
            } catch (e: ApiException) {
                searchResults.value = emptyList()
                searchError.value = e.message ?: Strings.tr("No pudimos buscar lugares.")
            } catch (_: Exception) {
                searchResults.value = emptyList()
                searchError.value = Strings.tr("No pudimos buscar lugares.")
            } finally {
                searchLoading.value = false
            }
        }
    }

    fun clearSearch() {
        searchJob?.cancel()
        searchQuery.value = Strings.tr("")
        searchResults.value = emptyList()
        searchError.value = null
        searchLoading.value = false
        selectedResult.value = null
        map()?.setSearchResult(null)
    }

    fun selectSearchResult(result: GeocodeResult) {
        selectedResult.value = result
        selectedPoint.value = null
        selectedPoi.value = null
        searchResults.value = emptyList()
        searchQuery.value = result.label
        map()?.setSelectedPoint(null)
        map()?.setSearchResult(result)
        map()?.moveTo(GeoPoint(result.lat, result.lng), zoomForType(result.type))
        viewModelScope.launch {
            val area = try {
                ApiClient.reverseArea(result.lat, result.lng)
            } catch (_: Exception) {
                null
            }
            if (area != null) areaLabel.value = area.label()
        }
    }

    private fun zoomForType(type: String?): Double = when (type) {
        "country" -> 5.0
        "state", "region", "province" -> 8.0
        "county" -> 10.0
        "city", "administrative" -> 12.0
        "municipality", "town" -> 13.0
        "village", "hamlet", "suburb", "neighbourhood", "quarter" -> 14.0
        else -> 15.0
    }

    private fun onCameraIdle(bounds: BBox) {
        lastBounds = bounds
        mapBounds.value = bounds
        poiJob?.cancel()
        if (activeCategories.value.isEmpty()) {
            pois.value = emptyList()
            map()?.setPois(emptyList())
            return
        }
        poiJob = viewModelScope.launch {
            delay(700)
            loadPois(bounds)
        }
    }

    private suspend fun loadPois(bounds: BBox) {
        val active = activeCategories.value
        val selected = categories.value.filter { it.slug in active }
        if (selected.isEmpty()) return
        poiLoading.value = true
        poiError.value = null
        try {
            val result = ApiClient.fetchPois(bounds, selected, 80)
            pois.value = result
            map()?.setPois(result, selected)
        } catch (e: Exception) {
            poiError.value = e.message ?: Strings.tr("No pudimos cargar los lugares cercanos.")
        } finally {
            poiLoading.value = false
        }
    }

    fun toggleCategory(slug: String) {
        val current = activeCategories.value
        activeCategories.value = if (slug in current) current - slug else current + slug
        val bounds = lastBounds ?: map()?.visibleBounds()
        if (bounds != null) {
            poiJob?.cancel()
            poiJob = viewModelScope.launch { loadPois(bounds) }
        } else {
            pois.value = emptyList()
            map()?.setPois(emptyList())
        }
    }

    // ── Autenticación y onboarding ──────────────────────────────────────────

    fun go(screen: AppScreen) {
        this.screen.value = screen
        authError.value = null
        authLoading.value = false
    }

    fun openLegal(returnTo: AppScreen) {
        legalReturnScreen = returnTo
        go(AppScreen.Legal)
    }

    fun closeLegal() {
        val target = legalReturnScreen
            ?: if (session.value != null) AppScreen.Settings else AppScreen.Map
        legalReturnScreen = null
        go(target)
    }

    fun signIn(email: String, password: String) {
        val cleanEmail = email.trim()
        if (cleanEmail.isEmpty() || password.isEmpty()) {
            authError.value = Strings.tr("Escribe tu correo y contraseña.")
            return
        }
        authLoading.value = true
        authError.value = null
        viewModelScope.launch {
            try {
                val result = ApiClient.signIn(cleanEmail, password)
                val acc = try {
                    ApiClient.fetchAccount(result.accessToken)
                } catch (_: Exception) {
                    null
                }
                account.value = acc
                val assurance = ApiClient.assuranceFor(result.accessToken, acc)
                val verifiedFactors = acc?.factors?.filter { it.status == "verified" }.orEmpty()
                if (verifiedFactors.isNotEmpty() && assurance.currentLevel != "aal2") {
                    pendingMfaSession.value = result
                    mfaFactors.value = verifiedFactors
                    screen.value = AppScreen.Mfa
                    return@launch
                }
                val p = try {
                    ApiClient.fetchProfile(result.accessToken, result.userId)
                } catch (_: Exception) {
                    null
                }
                afterLogin(result, p)
                screen.value = if (p != null && p.onboardedAt == null) AppScreen.Onboarding else AppScreen.Map
            } catch (e: ApiException) {
                authError.value = e.message ?: Strings.tr("No pudimos iniciar sesión.")
            } catch (_: Exception) {
                authError.value = Strings.tr("No pudimos iniciar sesión.")
            } finally {
                authLoading.value = false
            }
        }
    }

    fun signUp(email: String, password: String, acceptedLegal: Boolean) {
        val cleanEmail = email.trim()
        if (cleanEmail.isEmpty()) {
            authError.value = Strings.tr("Escribe tu correo.")
            return
        }
        if (password.length < 10 || !password.any { it.isUpperCase() } || !password.any { it.isDigit() }) {
            authError.value = Strings.tr("La contraseña debe tener al menos 10 caracteres, una mayúscula y un número.")
            return
        }
        if (!acceptedLegal) {
            authError.value = Strings.tr("Debes aceptar los términos y la privacidad para crear la cuenta.")
            return
        }
        authLoading.value = true
        authError.value = null
        viewModelScope.launch {
            try {
                val result = ApiClient.signUp(cleanEmail, password, acceptedLegal)
                if (result.session != null) {
                    val p = try {
                        ApiClient.fetchProfile(result.session.accessToken, result.session.userId)
                    } catch (_: Exception) {
                        null
                    }
                    afterLogin(result.session, p)
                    screen.value = AppScreen.Onboarding
                } else {
                    pendingEmail.value = cleanEmail
                    screen.value = AppScreen.Verify
                }
            } catch (e: ApiException) {
                authError.value = e.message ?: Strings.tr("No pudimos crear la cuenta.")
            } catch (_: Exception) {
                authError.value = Strings.tr("No pudimos crear la cuenta.")
            } finally {
                authLoading.value = false
            }
        }
    }

    fun resendVerification() {
        val email = pendingEmail.value.ifBlank { profile.value?.username.orEmpty() }
        if (email.isBlank()) return
        authLoading.value = true
        authError.value = null
        viewModelScope.launch {
            try {
                ApiClient.resendVerification(email)
                say("Te reenviamos el correo de verificación.")
            } catch (e: ApiException) {
                authError.value = e.message ?: Strings.tr("No pudimos reenviar el correo.")
            } finally {
                authLoading.value = false
            }
        }
    }

    fun resetPassword(email: String) {
        val cleanEmail = email.trim()
        if (cleanEmail.isEmpty()) {
            authError.value = Strings.tr("Escribe tu correo.")
            return
        }
        authLoading.value = true
        authError.value = null
        viewModelScope.launch {
            try {
                ApiClient.resetPassword(cleanEmail)
                say("Te enviamos un correo para recuperar tu contraseña.")
            } catch (e: ApiException) {
                authError.value = e.message ?: Strings.tr("No pudimos enviar el correo.")
            } finally {
                authLoading.value = false
            }
        }
    }

    fun finishOnboarding() {
        val current = session.value
        viewModelScope.launch {
            if (current != null) {
                try {
                    ApiClient.markOnboarded(current.accessToken, current.userId)
                    profile.value = profile.value?.copy(onboardedAt = Instant.now().toString())
                } catch (_: Exception) {
                }
            }
            store.onboardingSeen = true
            screen.value = AppScreen.Map
        }
    }

    fun signOut() {
        val current = session.value
        if (recordingState.value.status != TrackRecorderStatus.IDLE) {
            cancelRecording()
        }
        store.clearSession()
        session.value = null
        profile.value = null
        account.value = null
        pendingMfaSession.value = null
        mfaFactors.value = emptyList()
        mfaEnrollment.value = null
        recoveryStatus.value = null
        recoveryCodes.value = emptyList()
        sessions.value = emptyList()
        savedPlaces.value = emptyList()
        notifications.value = emptyList()
        tracks.value = emptyList()
        offlineRegions.value = emptyList()
        legalMissing.value = emptyList()
        storageUsage.value = null
        route.value = null
        routeDestination.value = null
        routeError.value = null
        selectedResult.value = null
        selectedPoint.value = null
        selectedPoi.value = null
        photoUrls.value = emptyMap()
        personalPlaceMarkers.value = emptyList()
        personalPlaceMarkersLoading.value = false
        personalPlaceMarkersError.value = null
        placeMarkerBusy.value = false
        placeMarkerImageModels.value = emptyMap()
        placeMarkerImageFiles.value = emptyMap()
        markerImageRequests.clear()
        PlaceMarkerImageCache.clear(app)
        File(app.filesDir, "place_markers_cache.json").delete()
        map()?.setSavedPlaces(emptyList())
        map()?.setPlaceMarkerData(emptyList(), emptyMap(), emptySet())
        map()?.setRoute(null)
        map()?.setSelectedPoint(null)
        map()?.setSearchResult(null)
        selectedMapTrackId.value = null
        map()?.setTracks(emptyList(), mapTracksVisible.value, null)
        NotificationWorker.cancel(app)
        NavigationForegroundService.stop(app)
        TrackStore.saveLocal(app, emptyList())
        store.pendingSettingsJson = null
        store.legalAcceptanceSignature = null
        viewModelScope.launch {
            OfflineQueue.clear(app)
            syncPendingCount()
        }
        screen.value = AppScreen.Map
        if (current != null) {
            viewModelScope.launch { ApiClient.signOutScope(current, "local") }
        }
    }

    // ── Lugares y fotos ─────────────────────────────────────────────────────

    private fun isNetworkFailure(e: Exception): Boolean {
        if (e is ApiException && e.code == "network") return true
        val m = e.message.orEmpty().lowercase()
        return m.contains("sin conexión") || m.contains("no pudimos conectar") ||
            m.contains("no está disponible") || m.contains("timeout") || m.contains("network") ||
            m.contains("offline") || m.contains("connection") || m.contains("unavailable")
    }

    private fun placesCacheFile(): File = File(app.filesDir, "saved_places_cache.json")

    private fun savePlacesCache(list: List<SavedPlace>) {
        try {
            val arr = JSONArray()
            for (place in list) {
                arr.put(
                    JSONObject()
                        .put("id", place.id)
                        .put("name", place.name)
                        .put("description", place.description ?: JSONObject.NULL)
                        .put("categoryId", place.categoryId ?: JSONObject.NULL)
                        .put("categoryName", place.categoryName ?: JSONObject.NULL)
                        .put("categoryNameEn", place.categoryNameEn ?: JSONObject.NULL)
                        .put("categorySlug", place.categorySlug ?: JSONObject.NULL)
                        .put("categoryIcon", place.categoryIcon ?: JSONObject.NULL)
                        .put("categoryImagePath", place.categoryImagePath ?: JSONObject.NULL)
                        .put("latitude", place.latitude)
                        .put("longitude", place.longitude)
                        .put("address", place.address ?: JSONObject.NULL)
                        .put("isFavorite", place.isFavorite)
                        .put("photoPaths", JSONArray(place.photoPaths)),
                )
            }
            placesCacheFile().writeText(arr.toString())
        } catch (_: Exception) {
        }
    }

    private fun loadPlacesCache(): List<SavedPlace> {
        return try {
            val file = placesCacheFile()
            if (!file.exists()) emptyList() else {
                val arr = JSONArray(file.readText())
                val result = ArrayList<SavedPlace>(arr.length())
                for (i in 0 until arr.length()) {
                    val item = arr.optJSONObject(i) ?: continue
                    val photos = item.optJSONArray("photoPaths")
                    val paths = ArrayList<String>()
                    if (photos != null) for (j in 0 until photos.length()) paths.add(photos.optString(j))
                    result.add(
                        SavedPlace(
                            id = item.optString("id"),
                            name = item.optString("name"),
                            description = item.optStringOrNull("description"),
                            categoryId = item.optStringOrNull("categoryId"),
                            categoryName = item.optStringOrNull("categoryName"),
                            categoryNameEn = item.optStringOrNull("categoryNameEn"),
                            categorySlug = item.optStringOrNull("categorySlug"),
                            categoryIcon = item.optStringOrNull("categoryIcon"),
                            categoryImagePath = item.optStringOrNull("categoryImagePath"),
                            latitude = item.optDouble("latitude"),
                            longitude = item.optDouble("longitude"),
                            address = item.optStringOrNull("address"),
                            isFavorite = item.optBoolean("isFavorite", false),
                            photoPaths = paths,
                        ),
                    )
                }
                result
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    private fun updatePlacesOptimistic(transform: (List<SavedPlace>) -> List<SavedPlace>) {
        val next = transform(savedPlaces.value)
        savedPlaces.value = next
        savePlacesCache(next)
        map()?.setSavedPlaces(next)
    }

    fun loadSavedPlaces() {
        val current = session.value ?: return
        savedPlacesLoading.value = true
        savedPlacesError.value = null
        viewModelScope.launch {
            try {
                val list = ApiClient.fetchSavedPlaces(current.accessToken, current.userId)
                savedPlaces.value = list
                savePlacesCache(list)
                map()?.setSavedPlaces(list)
            } catch (e: Exception) {
                val cached = loadPlacesCache()
                if (cached.isNotEmpty() && isNetworkFailure(e)) {
                    savedPlaces.value = cached
                    map()?.setSavedPlaces(cached)
                    savedPlacesError.value = Strings.tr("Sin conexión: mostrando tus lugares guardados en este dispositivo.")
                } else {
                    savedPlacesError.value = (e as? ApiException)?.message ?: Strings.tr("No pudimos cargar tus lugares.")
                }
            } finally {
                savedPlacesLoading.value = false
            }
        }
    }

    fun openPlaceFormFromMap(point: GeoPoint? = selectedPoint.value, initialName: String? = null, initialAddress: String? = null, categorySlug: String? = null) {
        if (session.value == null) {
            say("Inicia sesión para guardar lugares.")
            screen.value = AppScreen.Login
            return
        }
        val target = point ?: map()?.let { GeoPoint(AppConfig.INITIAL_LAT, AppConfig.INITIAL_LNG) }
        screen.value = AppScreen.PlaceForm(
            latitude = target?.lat ?: AppConfig.INITIAL_LAT,
            longitude = target?.lng ?: AppConfig.INITIAL_LNG,
            initialName = initialName,
            initialAddress = initialAddress ?: selectedPoi.value?.address,
            initialCategorySlug = categorySlug ?: selectedPoi.value?.category,
        )
    }

    fun openPlaceFormFromPoi(poi: Poi) {
        selectedPoint.value = null
        screen.value = AppScreen.PlaceForm(
            latitude = poi.lat,
            longitude = poi.lng,
            initialName = poi.name,
            initialAddress = poi.address,
            initialCategorySlug = poi.category,
        )
    }

    fun resolveAddress(lat: Double, lng: Double, onResult: (String?) -> Unit) {
        viewModelScope.launch {
            val address = try {
                ApiClient.reverseAddress(lat, lng)
            } catch (_: Exception) {
                null
            }
            onResult(address)
        }
    }

    fun savePlace(
        id: String?,
        name: String,
        description: String?,
        categoryId: String?,
        latitude: Double,
        longitude: Double,
        address: String?,
        isFavorite: Boolean,
        fromPlaces: Boolean,
    ) {
        val current = session.value ?: run {
            screen.value = AppScreen.Login
            return
        }
        val placeId = id ?: UUID.randomUUID().toString()
        val effectiveCategoryId = resolveCategoryId(categoryId)
        val matchedCategory = categoryId?.let { cid ->
            allPlaceCategories().firstOrNull { it.id == cid || it.slug == cid }
        }
        val categoryName = matchedCategory?.nameEs
        val existing = savedPlaces.value.firstOrNull { it.id == placeId }
        val optimistic = SavedPlace(
            id = placeId,
            name = name.trim(),
            description = description?.trim()?.takeIf { it.isNotEmpty() },
            categoryId = effectiveCategoryId,
            categoryName = categoryName ?: existing?.categoryName,
            categoryNameEn = matchedCategory?.nameEn ?: existing?.categoryNameEn,
            latitude = latitude,
            longitude = longitude,
            address = address?.trim()?.takeIf { it.isNotEmpty() },
            isFavorite = isFavorite,
            photoPaths = existing?.photoPaths.orEmpty(),
            categorySlug = matchedCategory?.slug ?: existing?.categorySlug,
            categoryIcon = matchedCategory?.icon ?: existing?.categoryIcon,
            categoryImagePath = matchedCategory?.imagePath ?: existing?.categoryImagePath,
        )
        updatePlacesOptimistic { list ->
            if (list.any { it.id == placeId }) list.map { if (it.id == placeId) optimistic else it }
            else listOf(optimistic) + list
        }
        val payload = JSONObject()
            .put("id", placeId)
            .put("name", name)
            .put("description", description ?: JSONObject.NULL)
            .put("categoryId", effectiveCategoryId ?: JSONObject.NULL)
            .put("latitude", latitude)
            .put("longitude", longitude)
            .put("address", address ?: JSONObject.NULL)
            .put("isFavorite", isFavorite)
        savedPlacesLoading.value = true
        viewModelScope.launch {
            try {
                ApiClient.upsertPlace(
                    token = current.accessToken,
                    userId = current.userId,
                    id = placeId,
                    name = name,
                    description = description,
                    categoryId = effectiveCategoryId,
                    latitude = latitude,
                    longitude = longitude,
                    address = address,
                    isFavorite = isFavorite,
                )
                say("Lugar guardado.")
                loadSavedPlaces()
                screen.value = if (fromPlaces) AppScreen.Places else AppScreen.Map
            } catch (e: Exception) {
                if (isNetworkFailure(e)) {
                    OfflineQueue.enqueue(app, "place_upsert", payload)
                    SyncWorker.schedule(app)
                    syncPendingCount()
                    say("Lugar guardado sin conexión. Se sincronizará al recuperar señal.")
                    screen.value = if (fromPlaces) AppScreen.Places else AppScreen.Map
                } else {
                    say((e as? ApiException)?.message ?: Strings.tr("No pudimos guardar el lugar."))
                    loadSavedPlaces()
                }
            } finally {
                savedPlacesLoading.value = false
            }
        }
    }

    fun deletePlace(placeId: String) {
        val current = session.value ?: return
        updatePlacesOptimistic { list -> list.filterNot { it.id == placeId } }
        if (screen.value is AppScreen.PlaceDetail) screen.value = AppScreen.Places
        viewModelScope.launch {
            try {
                ApiClient.deletePlace(current.accessToken, placeId)
                say("Lugar eliminado.")
                loadSavedPlaces()
            } catch (e: Exception) {
                if (isNetworkFailure(e)) {
                    OfflineQueue.enqueue(app, "place_delete", JSONObject().put("id", placeId))
                    SyncWorker.schedule(app)
                    syncPendingCount()
                    say("Lugar eliminado sin conexión. Se sincronizará al recuperar señal.")
                } else {
                    say((e as? ApiException)?.message ?: Strings.tr("No pudimos eliminar el lugar."))
                    loadSavedPlaces()
                }
            }
        }
    }

    fun toggleFavorite(place: SavedPlace) {
        val current = session.value ?: return
        val next = !place.isFavorite
        updatePlacesOptimistic { list ->
            list.map { if (it.id == place.id) it.copy(isFavorite = next) else it }
        }
        viewModelScope.launch {
            try {
                ApiClient.setPlaceFavorite(current.accessToken, place.id, next)
            } catch (e: Exception) {
                if (isNetworkFailure(e)) {
                    OfflineQueue.enqueue(
                        app,
                        "place_favorite",
                        JSONObject().put("id", place.id).put("favorite", next),
                    )
                    SyncWorker.schedule(app)
                    syncPendingCount()
                } else {
                    loadSavedPlaces()
                }
            }
        }
    }

    fun loadPhotoUrls(paths: List<String>) {
        val current = session.value ?: return
        val missing = paths.filter { it.isNotBlank() && !photoUrls.value.containsKey(it) }
        if (missing.isEmpty()) return
        viewModelScope.launch {
            val additions = HashMap<String, String>()
            for (path in missing) {
                val url = try {
                    ApiClient.signedPhotoUrl(current.accessToken, path)
                } catch (_: Exception) {
                    null
                }
                if (url != null) additions[path] = url
            }
            if (additions.isNotEmpty()) {
                photoUrls.value = photoUrls.value + additions
            }
        }
    }

    fun uploadPhoto(placeId: String, bytes: ByteArray) {
        val current = session.value ?: return
        if (bytes.isEmpty()) {
            say("No pudimos preparar la foto.")
            return
        }
        photoUploading.value = true
        val path = "${current.userId}/$placeId/${UUID.randomUUID()}.jpg"
        viewModelScope.launch {
            try {
                ApiClient.uploadPhotoBytes(current.accessToken, path, bytes)
                ApiClient.insertPhotoMetadata(current.accessToken, current.userId, placeId, path, bytes.size)
                say("Foto subida.")
                loadSavedPlaces()
                loadPhotoUrls(listOf(path))
            } catch (e: Exception) {
                if (isNetworkFailure(e)) {
                    OfflineQueue.enqueue(
                        app,
                        "photo_upload",
                        JSONObject()
                            .put("placeId", placeId)
                            .put("path", path)
                            .put("sizeBytes", bytes.size),
                        photoBytes = bytes,
                    )
                    SyncWorker.schedule(app)
                    syncPendingCount()
                    say("Foto en cola sin conexión. Se subirá al recuperar señal.")
                } else {
                    say((e as? ApiException)?.message ?: Strings.tr("No pudimos subir la foto."))
                }
            } finally {
                photoUploading.value = false
            }
        }
    }

    // ── Notificaciones ──────────────────────────────────────────────────────

    fun refreshNotifications() {
        val current = session.value ?: return
        notificationsLoading.value = true
        notificationsError.value = null
        viewModelScope.launch {
            try {
                notifications.value = ApiClient.fetchNotifications(current.accessToken, current.userId)
            } catch (e: ApiException) {
                notificationsError.value = e.message ?: Strings.tr("No pudimos cargar los avisos.")
            } catch (_: Exception) {
                notificationsError.value = Strings.tr("No pudimos cargar los avisos.")
            } finally {
                notificationsLoading.value = false
            }
        }
    }

    fun markNotificationRead(item: AppNotification) {
        if (item.readAt != null) return
        val current = session.value ?: return
        val now = Instant.now().toString()
        notifications.value = notifications.value.map {
            if (it.id == item.id) it.copy(readAt = now) else it
        }
        viewModelScope.launch {
            try {
                ApiClient.markNotificationRead(current.accessToken, item.id)
            } catch (_: Exception) {
            }
        }
    }

    fun markAllNotificationsRead() {
        val current = session.value ?: return
        val now = Instant.now().toString()
        notifications.value = notifications.value.map { if (it.readAt == null) it.copy(readAt = now) else it }
        viewModelScope.launch {
            try {
                ApiClient.markAllNotificationsRead(current.accessToken, current.userId)
            } catch (_: Exception) {
            }
        }
    }

    // ── Rutas ───────────────────────────────────────────────────────────────

    private val routeModes = listOf("walk", "bike", "car", "truck", "ebike")
    private val maxRouteStops = 3

    private fun formatRouteCoords(lat: Double, lng: Double): String =
        String.format(java.util.Locale.US, "%.5f, %.5f", lat, lng)

    private fun applyCurrentOriginIfAvailable() {
        val loc = userLocation.value ?: return
        routeOrigin.value = GeocodeResult("current", Strings.tr("Mi ubicación"), null, loc.lat, loc.lng, null)
    }

    private fun clearRouteResultForNewPlan() {
        route.value = null
        routeError.value = null
        map()?.setRoute(null)
    }

    fun openRoutePlanner(destination: GeocodeResult? = null) {
        routeError.value = null
        routeStops.value = emptyList()
        val chosen = destination ?: routeDestination.value ?: selectedResult.value
        if (destination != null) routeDestination.value = chosen
        else if (routeDestination.value == null) routeDestination.value = chosen
        val loc = userLocation.value
        if (loc != null) {
            routeOrigin.value = GeocodeResult("current", Strings.tr("Mi ubicación"), null, loc.lat, loc.lng, null)
        }
        plannerQuery.value = chosen?.label.orEmpty()
        plannerResults.value = emptyList()
        plannerSearchError.value = null
        screen.value = AppScreen.RoutePlanner
    }

    /** Abre Rutas con un destino concreto (p. ej. un punto marcado) y calcula. */
    fun openRouteTo(lat: Double, lng: Double, label: String? = null): Boolean {
        if (!lat.isFinite() || !lng.isFinite() || lat !in -90.0..90.0 || lng !in -180.0..180.0) return false
        clearRouteResultForNewPlan()
        routeStops.value = emptyList()
        val cleanLabel = label?.trim()?.take(120)?.takeIf { it.isNotEmpty() }
            ?: Strings.tr("Punto seleccionado")
        val destination = GeocodeResult(
            id = "point-${String.format(java.util.Locale.US, "%.5f-%.5f", lat, lng)}",
            label = cleanLabel,
            detail = formatRouteCoords(lat, lng),
            lat = lat,
            lng = lng,
            type = null,
        )
        routeDestination.value = destination
        applyCurrentOriginIfAvailable()
        plannerQuery.value = destination.label
        plannerResults.value = emptyList()
        plannerSearchError.value = null
        screen.value = AppScreen.RoutePlanner
        calculateRoute()
        return true
    }

    /** Rellena origen, puntos marcados y fin de un recorrido y recalcula con Valhalla. */
    fun openTrackAsRoute(track: Track, autoCalculate: Boolean = true): Boolean {
        val routeStopsData = trackRouteStops(track, maxRouteStops) ?: return false
        clearRouteResultForNewPlan()
        if (track.mode in routeModes) routeMode.value = track.mode
        routeOrigin.value = GeocodeResult(
            id = "track-origin-${track.id}",
            label = Strings.tr("Inicio del recorrido"),
            detail = formatRouteCoords(routeStopsData.origin.lat, routeStopsData.origin.lng),
            lat = routeStopsData.origin.lat,
            lng = routeStopsData.origin.lng,
            type = null,
        )
        routeStops.value = routeStopsData.stops.mapIndexed { index, stop ->
            GeocodeResult(
                id = "track-stop-${track.id}-$index",
                label = stop.label?.trim()?.take(120)?.takeIf { it.isNotEmpty() }
                    ?: Strings.trf("Punto {0}", index + 1),
                detail = formatRouteCoords(stop.lat, stop.lng),
                lat = stop.lat,
                lng = stop.lng,
                type = null,
            )
        }
        val destination = GeocodeResult(
            id = "track-destination-${track.id}",
            label = Strings.tr("Fin del recorrido"),
            detail = formatRouteCoords(routeStopsData.destination.lat, routeStopsData.destination.lng),
            lat = routeStopsData.destination.lat,
            lng = routeStopsData.destination.lng,
            type = null,
        )
        routeDestination.value = destination
        plannerQuery.value = destination.label
        plannerResults.value = emptyList()
        plannerSearchError.value = null
        screen.value = AppScreen.RoutePlanner
        if (autoCalculate) calculateRoute()
        return true
    }

    fun useTrackAsRoute(trackId: String): Boolean {
        val track = findTrack(trackId) ?: return false
        return openTrackAsRoute(track)
    }

    fun setRouteOrigin(result: GeocodeResult) {
        routeOrigin.value = result
    }

    fun setRouteDestination(result: GeocodeResult) {
        plannerSearchJob?.cancel()
        plannerSearchLoading.value = false
        plannerSearchError.value = null
        routeDestination.value = result
        plannerQuery.value = result.label
        plannerResults.value = emptyList()
    }

    fun clearRouteDestination() {
        routeDestination.value = null
    }

    fun addRouteStop(result: GeocodeResult) {
        if (routeStops.value.size >= maxRouteStops) return
        routeStops.value = routeStops.value + result
    }

    fun removeRouteStop(index: Int) {
        val current = routeStops.value
        if (index !in current.indices) return
        routeStops.value = current.filterIndexed { i, _ -> i != index }
    }

    fun onPlannerQueryChange(query: String) {
        plannerQuery.value = query
        plannerSearchJob?.cancel()
        plannerSearchError.value = null
        val destination = routeDestination.value
        if (destination != null && query.trim() == destination.label.trim()) {
            plannerResults.value = emptyList()
            plannerSearchLoading.value = false
            return
        }
        val text = query.trim()
        if (text.length < 3) {
            plannerResults.value = emptyList()
            plannerSearchLoading.value = false
            return
        }
        plannerSearchJob = viewModelScope.launch {
            delay(450)
            plannerSearchLoading.value = true
            try {
                plannerResults.value = ApiClient.searchPlaces(text, map()?.visibleBounds())
                plannerSearchError.value = null
            } catch (e: ApiException) {
                plannerResults.value = emptyList()
                plannerSearchError.value = e.message ?: Strings.tr("No pudimos buscar lugares.")
            } finally {
                plannerSearchLoading.value = false
            }
        }
    }

    fun setRouteMode(mode: String) {
        if (mode in routeModes) routeMode.value = mode
    }

    fun calculateRoute() {
        val destination = routeDestination.value
        if (destination == null) {
            routeError.value = Strings.tr("Elige un destino.")
            return
        }
        val origin = routeOrigin.value
        val via = routeStops.value.map { GeoPoint(it.lat, it.lng) }
        routeLoading.value = true
        routeError.value = null
        viewModelScope.launch {
            try {
                val vehicle = vehicleProfile.value
                val plan = ApiClient.route(
                    origin = GeoPoint(origin.lat, origin.lng),
                    destination = GeoPoint(destination.lat, destination.lng),
                    mode = routeMode.value,
                    destinationLabel = destination.label,
                    truckHeightM = vehicle.truckHeightM,
                    truckWeightT = vehicle.truckWeightT,
                    truckWidthM = vehicle.truckWidthM,
                    truckLengthM = vehicle.truckLengthM,
                    via = via,
                )
                route.value = plan
                map()?.setRoute(plan)
                map()?.fitRoute(plan)
                screen.value = AppScreen.Map
            } catch (e: ApiException) {
                routeError.value = e.message ?: Strings.tr("No pudimos calcular la ruta.")
            } catch (_: Exception) {
                routeError.value = Strings.tr("No pudimos calcular la ruta.")
            } finally {
                routeLoading.value = false
            }
        }
    }

    fun clearRoute() {
        route.value = null
        routeError.value = null
        routeStops.value = emptyList()
        map()?.setRoute(null)
    }

    fun startNavigation() {
        if (route.value == null) return
        screen.value = AppScreen.Navigation
    }

    fun recalculateRoute(from: GeoPoint, onDone: () -> Unit = {}) {
        val current = route.value ?: return
        viewModelScope.launch {
            try {
                val vehicle = vehicleProfile.value
                val plan = ApiClient.route(
                    origin = from,
                    destination = GeoPoint(current.destinationLat, current.destinationLng),
                    mode = current.mode,
                    destinationLabel = current.destination,
                    truckHeightM = vehicle.truckHeightM,
                    truckWeightT = vehicle.truckWeightT,
                    truckWidthM = vehicle.truckWidthM,
                    truckLengthM = vehicle.truckLengthM,
                )
                route.value = plan
                map()?.setRoute(plan)
                onDone()
            } catch (_: Exception) {
                onDone()
            }
        }
    }

    // ── Preferencias y sincronización ───────────────────────────────────────

    private fun backendStyleId(local: String): String = when (local) {
        "dark" -> "dark"
        "satellite" -> "satellite"
        else -> "mercedes"
    }

    private fun localStyleId(server: String?): String? = when (server) {
        "mercedes", "auto" -> "mercedes2013"
        "dark" -> "dark"
        "satellite" -> "satellite"
        else -> null
    }

    private fun refreshMapStyle() {
        applyMapStyle(map())
    }

    private fun activeColorProfile(): MapColorProfile? {
        val id = activeMapColorProfileId.value ?: return null
        return mapColorProfiles.value.firstOrNull { it.id == id }
    }

    fun profileById(id: String?): MapColorProfile? =
        id?.let { target -> mapColorProfiles.value.firstOrNull { it.id == target } }

    private fun baseAssetForProfile(profile: MapColorProfile): String =
        if (profile.baseStyle == MapColorProfiles.BASE_DARK) "dark" else "mercedes2013"

    /** Aplica el estilo integrado o el perfil de color activo al controlador dado. */
    fun applyMapStyle(target: MapController?) {
        val profile = activeColorProfile()
        val baseAsset = if (profile != null) baseAssetForProfile(profile) else mapStyle.value
        target?.setStyle(baseAsset, profile)
    }

    private fun persistColorProfiles(push: Boolean = true) {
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

    private fun syncPendingCount() {
        try {
            pendingSyncCount.value = OfflineQueue.pendingCount(app)
            lastSyncError.value = OfflineQueue.lastError(app)
            syncPlaceMarkerMapData()
        } catch (_: Exception) {
        }
    }

    fun refreshSyncState() = syncPendingCount()

    private fun localizedMode(mode: String): String = Strings.tr(
        when (mode) {
            "walk" -> "Caminar"
            "bike" -> "Bici"
            "car" -> "Auto"
            "truck" -> "Camión"
            "ebike" -> "Ebici"
            else -> mode
        },
    )

    private fun pushSettingsPatch(patch: JSONObject) {
        val current = session.value ?: return
        viewModelScope.launch {
            try {
                ApiClient.updateUserSettings(current.accessToken, current.userId, patch)
            } catch (e: Exception) {
                if (isNetworkFailure(e)) {
                    OfflineQueue.enqueue(app, "settings_update", patch)
                    SyncWorker.schedule(app)
                    syncPendingCount()
                }
            }
        }
    }

    private fun pushMarkerToMap() {
        val map = map() ?: return
        map.setMarkerSettings(markerSettings.value, markerLocalFile.value, mapMarkerSize.value)
        map.setReduceMotion(a11yReduceMotion.value)
        map.setMap3DImmersive(map3DImmersive.value)
    }

    private suspend fun downloadFile(url: String, target: File): Boolean = withContext(Dispatchers.IO) {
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

    private suspend fun applyServerSettings(current: UserSession) {
        val markerAtStart = markerSettings.value
        val markerLocalFileAtStart = markerLocalFile.value
        val mapMarkerSizeAtStart = mapMarkerSize.value
        val pendingSettings = try {
            OfflineQueue.load(app).filter { it.type == "settings_update" }.map { it.payload }
        } catch (_: Exception) {
            emptyList()
        }
        val settings = try {
            ApiClient.fetchUserSettings(current.accessToken, current.userId)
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
                distanceM = j.distanceM.coerceIn(50, 800),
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

    fun setLanguage(value: String) {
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

    fun setMapStyle(styleId: String) {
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

    fun setMapColorProfile(profileId: String?) {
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

    fun createMapColorProfile(name: String, baseStyle: String): MapColorProfile? {
        if (mapColorProfiles.value.size >= MapColorProfiles.MAX_PROFILES) return null
        val profile = MapColorProfile.newProfile(name, baseStyle).normalized()
        if (profile.name.isEmpty()) return null
        mapColorProfiles.value = mapColorProfiles.value + profile
        persistColorProfiles()
        return profile
    }

    fun saveMapColorProfile(profile: MapColorProfile): Boolean {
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

    fun duplicateMapColorProfile(profileId: String): MapColorProfile? {
        if (mapColorProfiles.value.size >= MapColorProfiles.MAX_PROFILES) return null
        val source = mapColorProfiles.value.firstOrNull { it.id == profileId } ?: return null
        val name = Strings.trf("Copia de {0}", source.name).take(60)
        val copy = MapColorProfile.newProfile(name, source.baseStyle).copy(tokens = source.tokens)
        mapColorProfiles.value = mapColorProfiles.value + copy
        persistColorProfiles()
        return copy
    }

    fun deleteMapColorProfile(profileId: String) {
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

    fun toggle3D() {
        is3D.value = !is3D.value
        store.is3D = is3D.value
        map()?.set3D(is3D.value)
        pushSettingsPatch(JSONObject().put("map_3d", is3D.value))
    }

    fun setMap3DImmersive(enabled: Boolean) {
        map3DImmersive.value = enabled
        store.map3DImmersive = enabled
        map()?.setMap3DImmersive(enabled)
        if (is3D.value) map()?.set3D(true)
        pushSettingsPatch(JSONObject().put("map_3d_immersive", enabled))
    }

    fun setMapMarkerSize(size: Float) {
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

    fun setLocationConsent(enabled: Boolean) {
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

    fun setNotificationsEnabled(enabled: Boolean) {
        notificationsEnabled.value = enabled
        store.notificationsEnabled = enabled
        if (enabled) NotificationWorker.schedule(app) else NotificationWorker.cancel(app)
        pushSettingsPatch(JSONObject().put("notifications_enabled", enabled))
    }

    fun setJunctionMode(mode: String) {
        if (mode !in listOf("split", "fullscreen", "off")) return
        junctionSettings.value = junctionSettings.value.copy(mode = mode)
        store.junctionMode = mode
        pushSettingsPatch(JSONObject().put("junction_view_mode", mode))
    }

    fun setJunctionTrigger(trigger: String) {
        if (trigger !in listOf("all_maneuvers", "complex_only", "manual")) return
        junctionSettings.value = junctionSettings.value.copy(trigger = trigger)
        store.junctionTrigger = trigger
        pushSettingsPatch(JSONObject().put("junction_view_trigger", trigger))
    }

    fun setJunctionDistance(distanceM: Int) {
        val value = distanceM.coerceIn(50, 800)
        junctionSettings.value = junctionSettings.value.copy(distanceM = value)
        store.junctionDistanceM = value
        pushSettingsPatch(JSONObject().put("junction_view_distance_m", value))
    }

    fun setJunctionDuration(duration: String) {
        if (duration !in listOf("until_passed", "3s", "5s")) return
        junctionSettings.value = junctionSettings.value.copy(duration = duration)
        store.junctionDuration = duration
        pushSettingsPatch(JSONObject().put("junction_view_duration", duration))
    }

    fun setMarkerPreset(preset: String) {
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

    fun setMarkerAnchor(anchor: String) {
        if (anchor !in listOf("center", "top", "bottom")) return
        store.markerAnchor = anchor
        markerSettings.value = markerSettings.value.copy(anchor = anchor)
        pushMarkerToMap()
        pushSettingsPatch(JSONObject().put("marker_anchor", anchor))
    }

    fun setMarkerScale(scale: Float) {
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

    fun setMarkerRotation(enabled: Boolean) {
        store.markerRotation = enabled
        markerSettings.value = markerSettings.value.copy(rotation = enabled)
        pushMarkerToMap()
        pushSettingsPatch(JSONObject().put("marker_rotation", enabled))
    }

    fun saveCustomMarker(originalBytes: ByteArray) {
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

    fun removeCustomMarker() {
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

    fun setVoiceMuted(muted: Boolean) {
        voiceMuted.value = muted
        store.voiceMuted = muted
    }

    fun setVoiceLocale(locale: String) {
        if (locale !in listOf("es_MX", "es_ES", "en_US")) return
        store.voiceLocale = locale
        voiceSettings.value = voiceSettings.value.copy(locale = locale)
        pushSettingsPatch(JSONObject().put("voice_locale", locale))
    }

    fun setVoiceRate(rate: Float) {
        val value = rate.coerceIn(0.7f, 1.3f)
        store.voiceRate = value
        voiceSettings.value = voiceSettings.value.copy(rate = value)
        pushSettingsPatch(JSONObject().put("voice_rate", value.toDouble()))
    }

    fun setVoiceVolume(volume: Float) {
        val value = volume.coerceIn(0f, 1f)
        store.voiceVolume = value
        voiceSettings.value = voiceSettings.value.copy(volume = value)
        pushSettingsPatch(JSONObject().put("voice_volume", value.toDouble()))
    }

    fun setTtsEngine(engine: String?) {
        store.ttsEngine = engine
        ttsEngine.value = engine
    }

    fun saveVehicleProfile(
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

    fun setA11yTextLarge(enabled: Boolean) {
        a11yTextLarge.value = enabled
        store.a11yTextLarge = enabled
        pushSettingsPatch(JSONObject().put("a11y_text_large", enabled))
    }

    fun setA11yHighContrast(enabled: Boolean) {
        a11yHighContrast.value = enabled
        store.a11yHighContrast = enabled
        pushSettingsPatch(JSONObject().put("a11y_high_contrast", enabled))
    }

    fun setA11yReduceMotion(enabled: Boolean) {
        a11yReduceMotion.value = enabled
        store.a11yReduceMotion = enabled
        map()?.setReduceMotion(enabled)
        pushSettingsPatch(JSONObject().put("a11y_reduce_motion", enabled))
    }

    // ── Seguridad y MFA ─────────────────────────────────────────────────────

    fun verifyMfaCode(code: String) {
        val pending = pendingMfaSession.value ?: return
        val clean = code.trim()
        if (clean.length != 6 || clean.any { !it.isDigit() }) {
            authError.value = Strings.tr("Escribe el código de 6 dígitos de tu app de autenticación.")
            return
        }
        val factor = mfaFactors.value.firstOrNull { it.factorType == "totp" && it.status == "verified" }
        if (factor == null) {
            authError.value = Strings.tr("Usa un código de respaldo para continuar.")
            return
        }
        authLoading.value = true
        authError.value = null
        viewModelScope.launch {
            try {
                val verified = ApiClient.mfaChallengeAndVerify(pending.accessToken, factor.id, clean, pending)
                val p = try {
                    ApiClient.fetchProfile(verified.accessToken, verified.userId)
                } catch (_: Exception) {
                    null
                }
                afterLogin(verified, p)
                screen.value = if (p != null && p.onboardedAt == null) AppScreen.Onboarding else AppScreen.Map
            } catch (e: ApiException) {
                authError.value = e.message ?: Strings.tr("No pudimos verificar el código.")
            } catch (_: Exception) {
                authError.value = Strings.tr("No pudimos verificar el código.")
            } finally {
                authLoading.value = false
            }
        }
    }

    fun verifyMfaRecoveryCode(code: String) {
        val pending = pendingMfaSession.value ?: return
        val clean = code.trim()
        if (clean.isEmpty()) {
            authError.value = Strings.tr("Escribe uno de tus códigos de respaldo.")
            return
        }
        authLoading.value = true
        authError.value = null
        viewModelScope.launch {
            try {
                val verified = ApiClient.mfaRecoveryVerify(pending.accessToken, clean, pending)
                val p = try {
                    ApiClient.fetchProfile(verified.accessToken, verified.userId)
                } catch (_: Exception) {
                    null
                }
                afterLogin(verified, p)
                screen.value = if (p != null && p.onboardedAt == null) AppScreen.Onboarding else AppScreen.Map
            } catch (e: ApiException) {
                authError.value = e.message ?: Strings.tr("No pudimos verificar el código de respaldo.")
            } catch (_: Exception) {
                authError.value = Strings.tr("No pudimos verificar el código de respaldo.")
            } finally {
                authLoading.value = false
            }
        }
    }

    fun cancelMfa() {
        pendingMfaSession.value = null
        mfaFactors.value = emptyList()
        authError.value = null
        authLoading.value = false
        screen.value = AppScreen.Login
    }

    fun loadSecurity(silent: Boolean = false) {
        val current = session.value ?: return
        if (!silent) securityLoading.value = true
        if (!silent) securityError.value = null
        viewModelScope.launch {
            try {
                val acc = ApiClient.fetchAccount(current.accessToken)
                account.value = acc
                mfaFactors.value = acc.factors
                val verified = acc.factors.filter { it.status == "verified" }
                val hasTotp = verified.any { it.factorType == "totp" }
                val serverMethod = try {
                    ApiClient.fetchUserSettings(current.accessToken, current.userId).twoFactorMethod
                } catch (_: Exception) {
                    null
                }
                store.twoFactorMethod = when {
                    hasTotp -> "totp"
                    serverMethod != null && serverMethod != "totp" -> serverMethod
                    else -> "none"
                }
                recoveryStatus.value = try {
                    ApiClient.mfaRecoveryStatus(current.accessToken)
                } catch (_: Exception) {
                    null
                }
                sessions.value = try {
                    ApiClient.listMySessions(current.accessToken)
                } catch (_: Exception) {
                    emptyList()
                }
            } catch (e: Exception) {
                if (!silent) securityError.value = (e as? ApiException)?.message ?: Strings.tr("No pudimos cargar la seguridad de la cuenta.")
            } finally {
                securityLoading.value = false
            }
        }
    }

    fun startTotpEnrollment() {
        val current = session.value ?: return
        securityLoading.value = true
        securityError.value = null
        securityNotice.value = null
        viewModelScope.launch {
            try {
                mfaEnrollment.value = ApiClient.mfaEnrollTotp(current.accessToken, "Nortia Android")
            } catch (e: ApiException) {
                securityError.value = e.message ?: Strings.tr("No pudimos iniciar la verificación en dos pasos.")
            } catch (_: Exception) {
                securityError.value = Strings.tr("No pudimos iniciar la verificación en dos pasos.")
            } finally {
                securityLoading.value = false
            }
        }
    }

    fun confirmTotpEnrollment(code: String) {
        val current = session.value ?: return
        val enrollment = mfaEnrollment.value ?: return
        val clean = code.trim()
        if (clean.length != 6 || clean.any { !it.isDigit() }) {
            securityError.value = Strings.tr("Escribe el código de 6 dígitos.")
            return
        }
        securityLoading.value = true
        securityError.value = null
        securityNotice.value = null
        viewModelScope.launch {
            try {
                val upgraded = ApiClient.mfaChallengeAndVerify(current.accessToken, enrollment.factorId, clean, current)
                store.saveSession(upgraded)
                session.value = upgraded
                ApiClient.updateUserSettings(
                    upgraded.accessToken,
                    upgraded.userId,
                    JSONObject().put("two_factor_method", "totp"),
                )
                store.twoFactorMethod = "totp"
                mfaEnrollment.value = null
                securityNotice.value = Strings.tr("Verificación en dos pasos activada.")
                loadSecurity(silent = true)
            } catch (e: ApiException) {
                securityError.value = e.message ?: Strings.tr("Código incorrecto.")
            } catch (_: Exception) {
                securityError.value = Strings.tr("No pudimos activar la verificación en dos pasos.")
            } finally {
                securityLoading.value = false
            }
        }
    }

    fun cancelTotpEnrollment() {
        val current = session.value ?: return
        val enrollment = mfaEnrollment.value ?: return
        mfaEnrollment.value = null
        securityError.value = null
        viewModelScope.launch {
            runCatching { ApiClient.mfaUnenroll(current.accessToken, enrollment.factorId) }
            loadSecurity(silent = true)
        }
    }

    fun disableTotp(code: String) {
        val current = session.value ?: return
        val clean = code.trim()
        if (clean.length != 6 || clean.any { !it.isDigit() }) {
            securityError.value = Strings.tr("Escribe tu código actual de 6 dígitos para desactivar.")
            return
        }
        val factor = mfaFactors.value.firstOrNull { it.factorType == "totp" && it.status == "verified" }
        if (factor == null) {
            securityError.value = Strings.tr("No hay una app de autenticación activa.")
            return
        }
        securityLoading.value = true
        securityError.value = null
        securityNotice.value = null
        viewModelScope.launch {
            try {
                val reauth = ApiClient.mfaChallengeAndVerify(current.accessToken, factor.id, clean, current)
                store.saveSession(reauth)
                session.value = reauth
                val hasRecovery = account.value?.factors?.any {
                    it.factorType == "recovery_code" && it.status == "verified"
                } == true
                if (hasRecovery) {
                    runCatching { ApiClient.mfaRecoveryUnenroll(reauth.accessToken) }
                }
                ApiClient.mfaUnenroll(reauth.accessToken, factor.id)
                ApiClient.updateUserSettings(
                    reauth.accessToken,
                    reauth.userId,
                    JSONObject().put("two_factor_method", "none"),
                )
                store.twoFactorMethod = "none"
                securityNotice.value = Strings.tr("Verificación en dos pasos desactivada.")
                loadSecurity(silent = true)
            } catch (e: ApiException) {
                securityError.value = e.message ?: Strings.tr("No pudimos desactivar la verificación.")
            } catch (_: Exception) {
                securityError.value = Strings.tr("No pudimos desactivar la verificación.")
            } finally {
                securityLoading.value = false
            }
        }
    }

    fun generateRecoveryCodes() {
        val current = session.value ?: return
        securityLoading.value = true
        securityError.value = null
        securityNotice.value = null
        viewModelScope.launch {
            try {
                val codes = ApiClient.mfaRecoveryGenerate(current.accessToken)
                recoveryCodes.value = codes
                securityNotice.value = Strings.tr("Códigos de respaldo creados. Guárdalos en un lugar seguro; no se volverán a mostrar.")
                recoveryStatus.value = try { ApiClient.mfaRecoveryStatus(current.accessToken) } catch (_: Exception) { codes.size to codes.size }
            } catch (e: ApiException) {
                securityError.value = e.message ?: Strings.tr("No pudimos generar los códigos de respaldo.")
            } catch (_: Exception) {
                securityError.value = Strings.tr("No pudimos generar los códigos de respaldo.")
            } finally {
                securityLoading.value = false
            }
        }
    }

    fun regenerateRecoveryCodes() {
        val current = session.value ?: return
        securityLoading.value = true
        securityError.value = null
        securityNotice.value = null
        viewModelScope.launch {
            try {
                val codes = ApiClient.mfaRecoveryRegenerate(current.accessToken)
                recoveryCodes.value = codes
                securityNotice.value = Strings.tr("Códigos de respaldo regenerados. Los anteriores ya no funcionan.")
                recoveryStatus.value = try { ApiClient.mfaRecoveryStatus(current.accessToken) } catch (_: Exception) { codes.size to codes.size }
            } catch (e: ApiException) {
                securityError.value = e.message ?: Strings.tr("No pudimos regenerar los códigos.")
            } catch (_: Exception) {
                securityError.value = Strings.tr("No pudimos regenerar los códigos.")
            } finally {
                securityLoading.value = false
            }
        }
    }

    fun unenrollRecoveryCodes() {
        val current = session.value ?: return
        securityLoading.value = true
        securityError.value = null
        securityNotice.value = null
        viewModelScope.launch {
            try {
                ApiClient.mfaRecoveryUnenroll(current.accessToken)
                recoveryCodes.value = emptyList()
                securityNotice.value = Strings.tr("Códigos de respaldo eliminados.")
                loadSecurity(silent = true)
            } catch (e: ApiException) {
                securityError.value = e.message ?: Strings.tr("No pudimos eliminar los códigos.")
            } catch (_: Exception) {
                securityError.value = Strings.tr("No pudimos eliminar los códigos.")
            } finally {
                securityLoading.value = false
            }
        }
    }

    fun hideRecoveryCodes() {
        recoveryCodes.value = emptyList()
    }

    fun refreshSecurity() = loadSecurity()

    fun signOutEverywhere() {
        val current = session.value ?: return
        securityLoading.value = true
        securityError.value = null
        viewModelScope.launch {
            try {
                ApiClient.signOutScope(current, "global")
            } catch (_: Exception) {
            } finally {
                securityLoading.value = false
                signOut()
                screen.value = AppScreen.Login
            }
        }
    }

    // ── Recorridos ──────────────────────────────────────────────────────────

    private val recordingModes = listOf("walk", "bike", "car", "truck", "ebike")

    fun setRecordingName(name: String) {
        recordingName.value = name
        TrackRecordingService.setSessionName(app, name)
    }

    fun setRecordingMode(mode: String) {
        if (mode !in recordingModes) return
        recordingMode.value = mode
        TrackRecordingService.setSessionMode(app, mode)
    }

    fun startRecording(name: String, mode: String) {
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

    fun pauseRecording() {
        TrackRecordingService.pause(app)
    }

    fun resumeRecording() {
        TrackRecordingService.resume(app)
    }

    fun cancelRecording() {
        TrackRecordingService.cancel(app)
        recordingState.value = RecordingUiState()
    }

    fun discardRecoveredRecording() {
        if (recordingState.value.status == TrackRecorderStatus.PAUSED) {
            TrackRecordingService.cancel(app)
            recordingState.value = RecordingUiState()
            say("Recorrido descartado.")
        }
    }

    fun stopRecording() {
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

    fun markWaypoint(label: String = ""): Boolean {
        val waypoint = TrackRecordingService.markWaypoint(app, label)
        if (waypoint == null) {
            say("Espera a que llegue la primera ubicación para marcar un punto.")
            return false
        }
        say("Punto marcado.")
        return true
    }

    fun removeWaypoint(index: Int) {
        TrackRecordingService.removeWaypoint(app, index)
    }

    private fun handleFinishedRecording(finished: FinishedRecording) {
        val current = session.value
        if (current == null) {
            say("Inicia sesión para guardar el recorrido.")
            return
        }
        val recorded = finished.recorded
        if (recorded.points.size < 2) return
        val now = Instant.now().toString()
        val track = Track(
            id = UUID.randomUUID().toString(),
            userId = current.userId,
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

    private fun saveNewTrack(track: Track) {
        val merged = listOf(track) + tracks.value.filterNot { it.id == track.id }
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
                if (isNetworkFailure(e)) {
                    OfflineQueue.enqueue(app, "track_upsert", TrackStore.pendingTrackPayload(track))
                    SyncWorker.schedule(app)
                    syncPendingCount()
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

    private fun markTrackSynced(id: String, error: String?) {
        updateTrackState(id) { it.copy(pending = error != null, syncError = error) }
    }

    private fun updateTrackState(id: String, transform: (Track) -> Track) {
        val next = tracks.value.map { if (it.id == id) transform(it) else it }
        tracks.value = next
        TrackStore.saveLocal(app, next)
        syncMapTracks()
    }

    fun loadTracks() {
        val local = TrackStore.loadLocal(app)
        val current = session.value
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
                val merged = (server.map { s ->
                    val l = localById[s.id]
                    if (l != null && l.pending) l else s
                } + local.filter { it.pending && it.id !in serverIds })
                    .sortedByDescending { it.startedAt }
                tracks.value = merged
                TrackStore.saveLocal(app, merged)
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

    fun importGpx(text: String, fileName: String) {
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

    fun deleteTrack(track: Track) {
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

    fun exportTrackGpx(track: Track): String? {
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

    fun findTrack(id: String): Track? = tracks.value.firstOrNull { it.id == id }

    // ── Capa de recorridos en el mapa ───────────────────────────────────────

    private fun syncMapTracks(target: MapController? = map()) {
        val list = tracks.value
        val selected = selectedMapTrackId.value
        if (selected != null && list.none { it.id == selected }) {
            selectedMapTrackId.value = null
        }
        target?.setTracks(list, mapTracksVisible.value, selectedMapTrackId.value)
    }

    fun toggleMapTracks() {
        val next = !mapTracksVisible.value
        mapTracksVisible.value = next
        map()?.setTracksVisible(next)
    }

    fun selectMapTrack(trackId: String) {
        val track = tracks.value.firstOrNull { it.id == trackId } ?: return
        selectedMapTrackId.value = track.id
        selectedPoint.value = null
        selectedPoi.value = null
        selectedResult.value = null
        map()?.setSelectedPoint(null)
        map()?.setSearchResult(null)
        map()?.setSelectedTrack(track.id)
    }

    fun closeMapTrackSelection() {
        selectedMapTrackId.value = null
        map()?.setSelectedTrack(null)
    }

    fun openTrackOnMap(trackId: String) {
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

    // ── Mapas sin conexión ─────────────────────────────────────────────────

    private fun syncOfflineStatuses(states: Map<String, com.nortia.app.data.LocalOfflineRegion>) {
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

    fun loadRoutePacks() {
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

    fun downloadRoutePack(pack: RoutePackCatalogEntry) {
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

    fun cancelRoutePackDownload() {
        val active = RoutePacksManager.downloadState.value
        if (active?.isActive == true) {
            RoutePacksManager.cancelDownload()
            routePackJob?.cancel()
            routePackJob = null
        }
    }

    fun deleteRoutePack(packId: String) {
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

    fun loadOfflineRegions() {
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

    fun startOfflineDownload(region: OfflineRegion) {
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

    fun pauseOfflineDownload(regionId: String) {
        OfflineMapsManager.pause(regionId)
    }

    fun resumeOfflineDownload(region: OfflineRegion) {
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

    fun deleteOfflineDownload(regionId: String) {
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

    fun deleteAllOfflineDownloads() {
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

    fun downloadCurrentArea(name: String) {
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

    // ── Legal, versiones, almacenamiento y cuenta ──────────────────────────

    fun loadLegal() {
        legalLoading.value = true
        legalError.value = null
        viewModelScope.launch {
            try {
                val docs = ApiClient.fetchActiveLegalDocuments()
                legalDocuments.value = docs
                val current = session.value
                if (current != null) {
                    val accepted = ApiClient.fetchLegalAcceptances(current.accessToken, current.userId)
                        .map { it.documentId }.toSet()
                    legalMissing.value = docs.filter { it.requiresReacceptance && it.id !in accepted }
                } else {
                    legalMissing.value = emptyList()
                }
            } catch (e: Exception) {
                if (legalDocuments.value.isEmpty()) {
                    legalError.value = (e as? ApiException)?.message ?: Strings.tr("No pudimos cargar los documentos legales.")
                }
            } finally {
                legalLoading.value = false
            }
        }
    }

    fun acceptLegalDocuments(ids: List<String>) {
        val current = session.value ?: return
        if (ids.isEmpty()) return
        legalBusy.value = true
        legalError.value = null
        viewModelScope.launch {
            try {
                ApiClient.acceptLegalDocuments(current.accessToken, ids)
                store.legalAcceptanceSignature = "${Instant.now()}:${ids.sorted().joinToString(",")}"
                say("Documentos legales aceptados.")
                loadLegal()
            } catch (e: Exception) {
                legalError.value = (e as? ApiException)?.message ?: Strings.tr("No pudimos registrar la aceptación.")
            } finally {
                legalBusy.value = false
            }
        }
    }

    private fun compareVersions(a: String?, b: String?): Int {
        if (a.isNullOrBlank() || b.isNullOrBlank()) return 0
        val pa = a.trim().removePrefix("v").split(".", "-").mapNotNull { it.toIntOrNull() }
        val pb = b.trim().removePrefix("v").split(".", "-").mapNotNull { it.toIntOrNull() }
        val size = maxOf(pa.size, pb.size)
        for (i in 0 until size) {
            val x = pa.getOrElse(i) { 0 }
            val y = pb.getOrElse(i) { 0 }
            if (x != y) return x.compareTo(y)
        }
        return 0
    }

    fun checkVersionsAndAnnouncements(requested: Boolean = false) {
        if (requested) {
            updateChecking.value = true
            updateCheckError.value = null
        }
        updateCheckJob?.cancel()
        updateCheckJob = viewModelScope.launch {
            try {
                val versions = ApiClient.fetchAppVersions()
                val settings = ApiClient.fetchVersionSettings()
                appVersions.value = versions
                versionSettings.value = settings
                val currentVersion = AppConfig.APP_VERSION_NAME
                val currentCode = BuildConfig.VERSION_CODE
                val update = UpdateRules.selectUpdate(currentCode, versions, settings)
                availableUpdate.value = update
                updateRequired.value = update?.required == true
                updateCheckError.value = null
                val latest = versions.firstOrNull()
                if (latest != null) {
                    val seen = store.lastSeenVersion
                    val seenThis = seen == latest.id || seen == latest.version
                    val newerThanInstalled = compareVersions(latest.version, currentVersion) > 0 ||
                        (latest.androidVersionCode != null && latest.androidVersionCode > currentCode)
                    latestVersionNotice.value = if (!seenThis && newerThanInstalled) latest else null
                } else {
                    latestVersionNotice.value = null
                }
                if (update != null) {
                    val dismissed = store.dismissedUpdateVersionCode == update.versionCode
                    if (update.required || requested) {
                        showUpdateDialog.value = true
                    } else if (!dismissed &&
                        store.lastSeenVersion != update.versionInfo.id &&
                        store.lastSeenVersion != update.versionInfo.version
                    ) {
                        showUpdateDialog.value = true
                    }
                } else if (requested) {
                    showUpdateDialog.value = false
                    say("No hay actualizaciones disponibles.")
                }
            } catch (_: Exception) {
                if (requested) {
                    updateCheckError.value = Strings.tr("No pudimos comprobar actualizaciones. Revisa tu conexión e inténtalo de nuevo.")
                    showUpdateDialog.value = true
                } else if (showUpdateDialog.value && availableUpdate.value == null) {
                    updateCheckError.value = Strings.tr("No pudimos comprobar actualizaciones. Revisa tu conexión e inténtalo de nuevo.")
                }
            } finally {
                if (requested) updateChecking.value = false
            }
        }
    }

    fun openUpdateDialog() {
        val ready = UpdateManager.state.value as? UpdateDownloadState.Ready
        if (availableUpdate.value == null && ready != null) {
            availableUpdate.value = ready.info
            updateRequired.value = ready.info.required
        }
        showUpdateDialog.value = true
        checkVersionsAndAnnouncements(requested = true)
    }

    fun retryUpdateCheck() {
        checkVersionsAndAnnouncements(requested = true)
    }

    fun dismissUpdateDialog() {
        if (updateRequired.value) return
        availableUpdate.value?.let { store.dismissedUpdateVersionCode = it.versionCode }
        showUpdateDialog.value = false
        updateCheckError.value = null
    }

    fun startUpdateDownload(info: AppUpdateInfo) {
        showUpdateDialog.value = true
        updateCheckError.value = null
        val currentState = UpdateManager.state.value
        if (currentState is UpdateDownloadState.Ready && currentState.info.versionCode == info.versionCode) return
        if (!UpdateDownloadService.start(app, info)) {
            updateCheckError.value = Strings.tr("No pudimos iniciar la descarga de la actualización.")
        }
    }

    fun markVersionSeen(version: AppVersionInfo) {
        store.lastSeenVersion = version.id
        latestVersionNotice.value = null
        val current = session.value ?: return
        viewModelScope.launch {
            runCatching { ApiClient.markVersionSeen(current.accessToken, current.userId, version.id) }
        }
    }

    fun markLatestVersionSeen() {
        val latest = appVersions.value.firstOrNull() ?: return
        markVersionSeen(latest)
    }

    fun loadStorageInfo() {
        storageLoading.value = true
        storageError.value = null
        val current = session.value
        viewModelScope.launch {
            try {
                val quotas = try {
                    ApiClient.fetchStorageQuotas()
                } catch (_: Exception) {
                    StorageQuotas(500L * 1024 * 1024, 2048L * 1024 * 1024)
                }
                storageQuotas.value = quotas
                storageUsage.value = if (current != null) {
                    ApiClient.fetchStorageUsage(current.accessToken, current.userId)
                } else {
                    StorageUsage(0L, 0, 0L, 0)
                }
            } catch (e: Exception) {
                storageError.value = (e as? ApiException)?.message ?: Strings.tr("No pudimos cargar el almacenamiento.")
            } finally {
                storageLoading.value = false
            }
        }
    }

    fun clearPendingQueue() {
        viewModelScope.launch {
            OfflineQueue.clear(app)
            syncPendingCount()
            say("Cola de sincronización vaciada.")
        }
    }

    fun clearAmbientMapCache() {
        OfflineMapsManager.clearAmbientCache(app) { error ->
            say(if (error == null) Strings.tr("Caché temporal del mapa limpiada.") else error)
        }
    }

    fun syncPendingNow() {
        val current = session.value ?: run {
            say("Inicia sesión para sincronizar.")
            return
        }
        viewModelScope.launch {
            securityLoading.value = false
            val result = try {
                val refreshed = ApiClient.refreshSession(current)
                val activeSession = if (refreshed != null) {
                    store.saveSession(refreshed)
                    session.value = refreshed
                    refreshed
                } else current
                OfflineQueue.flush(app, activeSession.accessToken, activeSession.userId)
            } catch (e: Exception) {
                say(Strings.trf("No pudimos sincronizar: {0}", e.message ?: Strings.tr("sin conexión")))
                syncPendingCount()
                return@launch
            }
            syncPendingCount()
            if (result.remaining == 0) {
                say("Todo sincronizado.")
            } else {
                say(
                    Strings.trf(
                        "Quedan {0} elementos pendientes. {1}",
                        result.remaining,
                        result.lastError.orEmpty(),
                    ).trim(),
                )
            }
            loadSavedPlaces()
            loadTracks()
        }
    }

    fun loadAccountAndSecurity() {
        loadSecurity()
    }

    fun exportAccountData() {
        val current = session.value ?: return
        accountBusy.value = true
        accountError.value = null
        accountExportUrl.value = null
        viewModelScope.launch {
            try {
                val result: ExportResult = ApiClient.exportAccountData(current.accessToken)
                accountExportUrl.value = result.url
            } catch (e: Exception) {
                accountError.value = (e as? ApiException)?.message ?: Strings.tr("No pudimos preparar la exportación.")
            } finally {
                accountBusy.value = false
            }
        }
    }

    fun deleteAccount() {
        val current = session.value ?: return
        accountBusy.value = true
        accountError.value = null
        viewModelScope.launch {
            try {
                ApiClient.deleteAccount(current.accessToken)
                accountBusy.value = false
                signOut()
                screen.value = AppScreen.Login
                say("Tu cuenta y tus datos fueron eliminados.")
            } catch (e: Exception) {
                accountError.value = (e as? ApiException)?.message ?: Strings.tr("No pudimos eliminar la cuenta.")
                accountBusy.value = false
            }
        }
    }

    fun clearAccountFeedback() {
        accountError.value = null
        accountExportUrl.value = null
    }

    fun clearSecurityFeedback() {
        securityError.value = null
        securityNotice.value = null
    }

    override fun onCleared() {
        locationCancel?.invoke()
        super.onCleared()
    }
}
