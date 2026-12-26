package com.nortia.app

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.nortia.app.data.CrashReporter
import com.nortia.app.data.ApiClient
import com.nortia.app.data.ApiException
import com.nortia.app.data.AppConfig
import com.nortia.app.data.AppNotification
import com.nortia.app.data.AppUpdateInfo
import com.nortia.app.data.AppVersionInfo
import com.nortia.app.data.BBox
import com.nortia.app.data.FallbackData
import com.nortia.app.data.GeoPoint
import com.nortia.app.data.GeocodeResult
import com.nortia.app.data.JunctionSettings
import com.nortia.app.data.LegalDocument
import com.nortia.app.data.LocationHelper
import com.nortia.app.data.MapColorProfile
import com.nortia.app.data.MapColorProfiles
import com.nortia.app.data.MarkerSettings
import com.nortia.app.data.MarkerSizing
import com.nortia.app.data.MfaEnrollment
import com.nortia.app.data.MfaFactor
import com.nortia.app.data.OfflineMapsManager
import com.nortia.app.data.OfflineQueue
import com.nortia.app.data.writeTextAtomic
import com.nortia.app.data.OfflineRegion
import com.nortia.app.data.Poi
import com.nortia.app.data.PoiCategory
import com.nortia.app.data.PoiIcons
import com.nortia.app.data.PlaceMarkerImage
import com.nortia.app.data.PlaceMarkerImageCache
import com.nortia.app.data.PlaceMarkerImageException
import com.nortia.app.data.Profile
import com.nortia.app.data.RoutePacksManager
import com.nortia.app.data.RouteAvoid
import com.nortia.app.data.RoutePlan
import com.nortia.app.data.SavedPlace
import com.nortia.app.data.SessionInfo
import com.nortia.app.data.SessionManager
import com.nortia.app.data.SessionStore
import com.nortia.app.data.StorageQuotas
import com.nortia.app.data.StorageUsage
import com.nortia.app.data.Track
import com.nortia.app.data.TrackRecorderStatus
import com.nortia.app.data.TrackWaypoint
import com.nortia.app.data.UserAccount
import com.nortia.app.data.UserSession
import com.nortia.app.data.VehicleProfile
import com.nortia.app.data.VersionSettings
import com.nortia.app.data.VoiceSettings
import com.nortia.app.data.optStringOrNull
import com.nortia.app.data.SupportConversation
import com.nortia.app.data.SupportMessage
import com.nortia.app.i18n.AppLocale
import com.nortia.app.i18n.Strings
import com.nortia.app.map.MapController
import com.nortia.app.service.TrackRecordingService
import com.nortia.app.worker.UpdateCheckWorker
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.UUID
import org.maplibre.android.camera.CameraPosition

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
    data class Support(
        val team: Boolean = false,
        val ticketId: String? = null,
        val compose: Boolean = false,
    ) : AppScreen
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

enum class PlannerField { ORIGIN, STOP, DESTINATION }

class NortiaViewModel(application: Application) : AndroidViewModel(application) {
    internal val app = application
    val store = SessionStore(application)

    val language = MutableStateFlow(store.language)
    val screen = MutableStateFlow<AppScreen>(AppScreen.Map)
    val session = MutableStateFlow<UserSession?>(store.loadSession())
    val profile = MutableStateFlow<Profile?>(null)
    val authLoading = MutableStateFlow(false)
    val authError = MutableStateFlow<String?>(null)
    val pendingEmail = MutableStateFlow("")

    val mapStyle = MutableStateFlow(store.mapStyle)
    internal val initialColorProfiles = MapColorProfile.listFromJson(store.mapColorProfilesJson)
    val mapColorProfiles = MutableStateFlow(initialColorProfiles)
    val activeMapColorProfileId = MutableStateFlow(
        store.mapColorProfileId?.takeIf { id -> initialColorProfiles.any { it.id == id } },
    )
    val is3D = MutableStateFlow(store.is3D)
    val map3DImmersive = MutableStateFlow(store.map3DImmersive)
    val mapMarkerSize = MutableStateFlow(MarkerSizing.normalizeMapMarkerSize(store.mapMarkerSize))
    val locationConsent = MutableStateFlow(store.locationConsent)
    val errorReportsEnabled = MutableStateFlow(store.errorReportsEnabled)
    val notificationsEnabled = MutableStateFlow(store.notificationsEnabled)
    val userLocation = MutableStateFlow<GeoPoint?>(null)
    internal var lastMapCamera: CameraPosition? = null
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
    internal var routePackJob: Job? = null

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
    val routeAvoid = MutableStateFlow(RouteAvoid())
    /** Ruta principal y alternativas del último cálculo; [route] es la elegida. */
    val routeOptions = MutableStateFlow<List<RoutePlan>>(emptyList())

    val routeOrigin = MutableStateFlow(UNKNOWN_ORIGIN)
    val routeDestination = MutableStateFlow<GeocodeResult?>(null)
    val routeStops = MutableStateFlow<List<GeocodeResult>>(emptyList())
    /** Qué dato rellena el buscador del planificador. */
    val plannerField = MutableStateFlow(PlannerField.DESTINATION)
    val plannerQuery = MutableStateFlow("")
    val plannerResults = MutableStateFlow<List<GeocodeResult>>(emptyList())
    val plannerSearchLoading = MutableStateFlow(false)
    val plannerSearchError = MutableStateFlow<String?>(null)

    val notifications = MutableStateFlow<List<AppNotification>>(emptyList())
    val notificationsLoading = MutableStateFlow(false)
    val notificationsError = MutableStateFlow<String?>(null)

    /** null mientras no se han cargado. */
    val supportInbox = MutableStateFlow<List<SupportConversation>?>(null)
    val supportMessages = MutableStateFlow<List<SupportMessage>?>(null)
    val supportError = MutableStateFlow<String?>(null)
    val supportBusy = MutableStateFlow(false)

    val message = MutableStateFlow<String?>(null)

    internal var controller: MapController? = null
    internal var searchJob: Job? = null
    internal var recalcJob: Job? = null
    internal var plannerSearchJob: Job? = null
    internal var poiJob: Job? = null
    internal var locationCancel: (() -> Unit)? = null
    internal var lastBounds: BBox? = null
    internal var settingsSyncJob: Job? = null
    internal var markerScaleSyncJob: Job? = null
    internal var mapMarkerSizeSyncJob: Job? = null
    internal var updateCheckJob: Job? = null
    internal var legalReturnScreen: AppScreen? = null
    internal var recoveryAnnounced = false
    internal val syncedOfflineStatus = HashMap<String, String>()
    internal val markerImageRequests = mutableSetOf<String>()

    init {
        // Solo el nombre: algunas pantallas llevan datos dentro.
        viewModelScope.launch {
            screen.collectLatest { CrashReporter.screen = it.toString().substringBefore("(") }
        }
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
        viewModelScope.launch {
            // La sesión puede renovarse desde cualquier petición o worker.
            SessionManager.current.collect { live ->
                if (live != null && session.value?.userId == live.userId) session.value = live
            }
        }
        viewModelScope.launch {
            SessionManager.expired.collect { expired -> if (expired) onSessionExpired() }
        }
        if (session.value != null) {
            restoreSession()
        } else {
            loadLegal()
        }
    }

    internal val uuidPattern = Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")

    internal fun isValidUuid(value: String?): Boolean = value != null && uuidPattern.matches(value)

    internal fun resolveCategoryId(raw: String?): String? {
        if (raw == null) return null
        if (isValidUuid(raw)) return raw
        return allPlaceCategories().firstOrNull { it.id == raw || it.slug == raw }?.id?.takeIf { isValidUuid(it) }
    }

    internal fun allPlaceCategories(): List<PoiCategory> = categories.value + personalPlaceMarkers.value

    internal fun categoriesCacheFile(): File = File(app.filesDir, "categories_cache.json")

    internal fun saveCategoriesCache(list: List<PoiCategory>) {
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
            categoriesCacheFile().writeTextAtomic(arr.toString())
        } catch (_: Exception) {
        }
    }

    internal fun loadCategoriesCache(): List<PoiCategory> {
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

    internal fun onMapClick(point: GeoPoint) {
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

    internal fun selectPoi(poi: Poi) {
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

    internal fun zoomForType(type: String?): Double = when (type) {
        "country" -> 5.0
        "state", "region", "province" -> 8.0
        "county" -> 10.0
        "city", "administrative" -> 12.0
        "municipality", "town" -> 13.0
        "village", "hamlet", "suburb", "neighbourhood", "quarter" -> 14.0
        else -> 15.0
    }

    internal fun onCameraIdle(bounds: BBox) {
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

    internal suspend fun loadPois(bounds: BBox) {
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


    internal fun placeMarkerErrorMessage(e: Exception, fallbackKey: String): String =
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

    internal val routeModes = listOf("walk", "bike", "car", "truck", "ebike")
    val maxRouteStops = 3

    internal fun formatRouteCoords(lat: Double, lng: Double): String =
        String.format(java.util.Locale.US, "%.5f, %.5f", lat, lng)

    internal fun applyCurrentOriginIfAvailable() {
        val loc = userLocation.value ?: return
        routeOrigin.value = GeocodeResult("current", Strings.tr("Mi ubicación"), null, loc.lat, loc.lng, null)
    }

    fun profileById(id: String?): MapColorProfile? =
        id?.let { target -> mapColorProfiles.value.firstOrNull { it.id == target } }

    internal fun baseAssetForProfile(profile: MapColorProfile): String =
        if (profile.baseStyle == MapColorProfiles.BASE_DARK) "dark" else "mercedes2013"

    /** Aplica el estilo integrado o el perfil de color activo al controlador dado. */
    fun applyMapStyle(target: MapController?) {
        val profile = activeColorProfile()
        val baseAsset = if (profile != null) baseAssetForProfile(profile) else mapStyle.value
        target?.setStyle(baseAsset, profile)
    }

    fun refreshSyncState() = syncPendingCount()

    internal fun localizedMode(mode: String): String = Strings.tr(
        when (mode) {
            "walk" -> "Caminar"
            "bike" -> "Bici"
            "car" -> "Auto"
            "truck" -> "Camión"
            "ebike" -> "Ebici"
            else -> mode
        },
    )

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

    internal val recordingModes = listOf("walk", "bike", "car", "truck", "ebike")

    override fun onCleared() {
        locationCancel?.invoke()
        super.onCleared()
    }

    internal companion object {
        /** Aún no hay origen: ni ubicación ni punto elegido. */
        val UNKNOWN_ORIGIN = GeocodeResult("unknown", "Sin origen", null, AppConfig.INITIAL_LAT, AppConfig.INITIAL_LNG, null)
    }
}
