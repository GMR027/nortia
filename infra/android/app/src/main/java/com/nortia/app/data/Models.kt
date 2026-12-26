package com.nortia.app.data

data class GeoPoint(val lat: Double, val lng: Double)

data class UserSession(
    val accessToken: String,
    val refreshToken: String?,
    val userId: String,
    val email: String,
)

data class Profile(
    val displayName: String?,
    val username: String?,
    val avatarUrl: String?,
    val onboardedAt: String?,
    val role: String? = null,
) {
    /** Cuentas que atienden la bandeja de soporte. */
    val isTeam: Boolean get() = role == "admin" || role == "super_admin"
}

data class AuthResult(
    val session: UserSession?,
    val needsVerification: Boolean = false,
    val message: String? = null,
)

data class GeocodeResult(
    val id: String,
    val label: String,
    val detail: String?,
    val lat: Double,
    val lng: Double,
    val type: String? = null,
)

data class PlaceArea(val city: String, val state: String? = null) {
    fun label(): String = if (state.isNullOrBlank() || state.equals(city, ignoreCase = true)) {
        city
    } else {
        "$city, $state"
    }
}

data class PoiCategory(
    val id: String,
    val slug: String,
    val nameEs: String,
    val nameEn: String,
    val icon: String,
    val osmTags: Map<String, List<String>>,
    val active: Boolean = true,
    val userId: String? = null,
    val imagePath: String? = null,
) {
    val isPersonal: Boolean get() = !userId.isNullOrBlank()

    fun displayName(english: Boolean = false): String = if (english) nameEn.ifBlank { nameEs } else nameEs.ifBlank { nameEn }
}

data class Poi(
    val id: String,
    val name: String,
    val lat: Double,
    val lng: Double,
    val category: String,
    val address: String?,
)

data class SavedPlace(
    val id: String,
    val name: String,
    val description: String?,
    val categoryId: String?,
    val categoryName: String?,
    val categoryNameEn: String? = null,
    val latitude: Double,
    val longitude: Double,
    val address: String?,
    val isFavorite: Boolean,
    val photoPaths: List<String>,
    val categorySlug: String? = null,
    val categoryIcon: String? = null,
    val categoryImagePath: String? = null,
)

/** Carril de Valhalla; los tres campos son máscaras de sentidos permitidos. */
data class NavigationLane(
    val directions: Int,
    val valid: Int? = null,
    val active: Int? = null,
)

data class RouteManeuver(
    val id: String,
    val type: Int,
    val instruction: String,
    val verbal: String,
    val beginIndex: Int,
    val endIndex: Int,
    val timeSeconds: Double,
    val streetName: String?,
    val roundaboutExit: Int? = null,
    val lanes: List<NavigationLane> = emptyList(),
    /** La siguiente maniobra llega enseguida. */
    val chained: Boolean = false,
)

/** Geometría codificada de un tramo y dónde empieza dentro de la ruta completa. */
data class RouteLegShape(val shape: String, val baseIndex: Int)

data class RoutePlan(
    val coordinates: List<GeoPoint>,
    val distanceMeters: Double,
    val durationSeconds: Int,
    val shape: String,
    val maneuvers: List<RouteManeuver>,
    val mode: String,
    val destination: String,
    val destinationLat: Double,
    val destinationLng: Double,
    /** Paradas intermedias, en orden. */
    val via: List<GeoPoint> = emptyList(),
    /** Lo que la persona pidió evitar; se conserva al recalcular. */
    val avoid: RouteAvoid = RouteAvoid(),
    val legShapes: List<RouteLegShape> = emptyList(),
)

data class RouteAvoid(
    val tolls: Boolean = false,
    val highways: Boolean = false,
    val ferries: Boolean = false,
)

data class AppNotification(
    val id: String,
    val type: String,
    val title: String,
    val body: String,
    val linkUrl: String?,
    val readAt: String?,
    val createdAt: String,
    val titleEs: String? = null,
    val titleEn: String? = null,
    val bodyEs: String? = null,
    val bodyEn: String? = null,
    val action: String? = null,
    val platform: String? = null,
    val versionCode: Int? = null,
    val version: String? = null,
) {
    fun localizedTitle(language: String): String =
        if (language == "en") titleEn?.takeIf { it.isNotBlank() } ?: title
        else titleEs?.takeIf { it.isNotBlank() } ?: title

    fun localizedBody(language: String): String =
        if (language == "en") bodyEn?.takeIf { it.isNotBlank() } ?: body
        else bodyEs?.takeIf { it.isNotBlank() } ?: body
}

data class MapStyleOption(val id: String, val label: String, val asset: String)

// ── Recorridos ────────────────────────────────────────────────────────────

data class TrackElevationPoint(
    val lng: Double,
    val lat: Double,
    val ele: Double?,
    val d: Double,
    val t: String? = null,
)

data class TrackWaypoint(
    val lat: Double,
    val lng: Double,
    val label: String? = null,
    val recordedAt: String? = null,
)

data class RecordedTrack(
    val startedAt: String,
    val endedAt: String?,
    val distanceM: Double,
    val ascentM: Double,
    val durationS: Int,
    val points: List<GeoPoint>,
    val elevationProfile: List<TrackElevationPoint>,
    val waypoints: List<TrackWaypoint> = emptyList(),
)

data class FinishedRecording(
    val name: String,
    val mode: String,
    val recorded: RecordedTrack,
)

data class Track(
    val id: String,
    val userId: String?,
    val name: String,
    val mode: String,
    val startedAt: String,
    val endedAt: String?,
    val distanceM: Double,
    val ascentM: Double,
    val durationS: Int,
    val points: List<GeoPoint>,
    val elevationProfile: List<TrackElevationPoint>,
    val createdAt: String,
    val pending: Boolean = false,
    val syncError: String? = null,
    val waypoints: List<TrackWaypoint> = emptyList(),
)

// ── Seguridad / MFA ───────────────────────────────────────────────────────

data class MfaFactor(
    val id: String,
    val friendlyName: String?,
    val factorType: String,
    val status: String,
)

data class UserAccount(
    val id: String,
    val email: String?,
    val emailConfirmedAt: String?,
    val factors: List<MfaFactor>,
)

data class MfaEnrollment(
    val factorId: String,
    val qrCodeSvg: String?,
    val secret: String,
    val uri: String?,
)

data class AuthAssurance(
    val currentLevel: String?,
    val nextLevel: String?,
)

// ── Mapa sin conexión ─────────────────────────────────────────────────────

data class OfflineRegion(
    val id: String,
    val slug: String,
    val nameEs: String,
    val nameEn: String,
    val ownerId: String?,
    val minLng: Double,
    val minLat: Double,
    val maxLng: Double,
    val maxLat: Double,
    val minZoom: Int,
    val maxZoom: Int,
    val version: String,
    val sizeBytes: Long,
    val sourceUrl: String?,
    val isActive: Boolean,
) {
    fun localizedName(language: String): String =
        if (language == "en") nameEn.ifBlank { nameEs } else nameEs.ifBlank { nameEn }
}

data class OfflineDownloadInfo(
    val regionId: String,
    val status: String,
    val progressPercent: Int,
    val downloadedBytes: Long,
    val totalBytes: Long?,
    val lastError: String?,
)

// ── Legal, versiones y almacenamiento ─────────────────────────────────────

data class LegalDocument(
    val id: String,
    val type: String,
    val version: String,
    val titleEs: String,
    val titleEn: String,
    val contentEs: String,
    val contentEn: String,
    val effectiveAt: String,
    val requiresReacceptance: Boolean,
) {
    fun localizedTitle(language: String): String =
        if (language == "en") titleEn.ifBlank { titleEs } else titleEs.ifBlank { titleEn }

    fun localizedContent(language: String): String =
        if (language == "en") contentEn.ifBlank { contentEs } else contentEs.ifBlank { contentEn }
}

data class LegalAcceptance(
    val documentId: String,
    val acceptedAt: String,
)

data class AppVersionInfo(
    val id: String,
    val version: String,
    val notesEs: String?,
    val notesEn: String?,
    val changelogMd: String?,
    val changelogMdEn: String?,
    val releasedAt: String,
    val androidVersionCode: Int? = null,
    val androidApkPath: String? = null,
    val androidApkSha256: String? = null,
    val androidApkSizeBytes: Long? = null,
) {
    fun localizedNotes(language: String): String =
        if (language == "en") notesEn?.takeIf { it.isNotBlank() } ?: notesEs.orEmpty()
        else notesEs?.takeIf { it.isNotBlank() } ?: notesEn.orEmpty()

    fun localizedChangelog(language: String): String? =
        if (language == "en") changelogMdEn?.takeIf { it.isNotBlank() } ?: changelogMd
        else changelogMd?.takeIf { it.isNotBlank() } ?: changelogMdEn
}

data class VersionSettings(
    val currentVersion: String?,
    val minSupportedVersion: String?,
    val minSupportedAndroidVersionCode: Int? = null,
)

data class StorageQuotas(
    val freeBytes: Long,
    val premiumBytes: Long,
)

data class StorageUsage(
    val photosBytes: Long,
    val photosCount: Int,
    val offlineBytes: Long,
    val offlineCount: Int,
)

data class ExportResult(
    val url: String,
    val expiresAt: String?,
    val sizeBytes: Long = 0,
)

data class PendingSyncSummary(
    val pendingCount: Int,
    val lastError: String? = null,
)

// ── Ajustes avanzados ─────────────────────────────────────────────────────

data class MarkerSettings(
    val preset: String = "arrow_red",
    val customPath: String? = null,
    val anchor: String = "center",
    val scale: Float = 1f,
    val rotation: Boolean = true,
)

data class VoiceSettings(
    val locale: String = "es_MX",
    val volume: Float = 0.9f,
    val rate: Float = 1f,
)

data class VehicleProfile(
    val truckHeightM: Double? = null,
    val truckWeightT: Double? = null,
    val truckWidthM: Double? = null,
    val truckLengthM: Double? = null,
    val ebikeRangeKm: Double? = null,
) {
    /** ¿La ruta supera la autonomía? Nulo si no se configuró. */
    fun exceedsEbikeRange(distanceMeters: Double): Boolean? =
        ebikeRangeKm?.takeIf { it > 0 }?.let { distanceMeters / 1_000 > it }
}

data class JunctionSettings(
    val mode: String = "split",
    val layout: String = "auto",
    val trigger: String = "all_maneuvers",
    val distanceM: Int = 200,
    val duration: String = "until_passed",
) {
    companion object {
        /** Límites que acepta la base de datos. */
        const val MIN_DISTANCE_M = 100
        const val MAX_DISTANCE_M = 1_000
    }
}

data class UserSettingsSnapshot(
    val locale: String? = null,
    val twoFactorMethod: String? = null,
    val mapStyle: String? = null,
    val mapColorProfiles: List<MapColorProfile>? = null,
    val mapColorProfileId: String? = null,
    val mapColorProfileIdPresent: Boolean = false,
    val map3d: Boolean? = null,
    val map3dImmersive: Boolean? = null,
    val mapMarkerSize: Float? = null,
    val marker: MarkerSettings? = null,
    val voice: VoiceSettings? = null,
    val vehicle: VehicleProfile? = null,
    val junction: JunctionSettings? = null,
    val a11yTextLarge: Boolean? = null,
    val a11yHighContrast: Boolean? = null,
    val a11yReduceMotion: Boolean? = null,
    val locationConsent: Boolean? = null,
    val notificationsEnabled: Boolean? = null,
)

data class SessionInfo(
    val id: String,
    val createdAt: String?,
    val updatedAt: String?,
    val userAgent: String?,
    val ip: String?,
    val aal: String?,
    val isCurrent: Boolean,
)
