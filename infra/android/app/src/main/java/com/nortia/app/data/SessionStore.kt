package com.nortia.app.data

import android.content.Context
import android.content.SharedPreferences
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import com.nortia.app.i18n.AppLocale
import org.json.JSONObject
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Guarda la sesión de Supabase cifrada con Android Keystore y preferencias
 * ligeras de la app (sin dependencias externas).
 */
class SessionStore(context: Context) {
    private val prefs: SharedPreferences =
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    init {
        // La ubicación empieza apagada, pero quien ya usaba la app conserva el
        // valor con el que venía funcionando.
        if (!prefs.contains(KEY_LOCATION_CONSENT)) {
            prefs.edit().putBoolean(KEY_LOCATION_CONSENT, prefs.all.isNotEmpty()).apply()
        }
    }

    fun loadSession(): UserSession? {
        val encrypted = prefs.getString(KEY_SESSION, null) ?: return null
        return try {
            val plain = decrypt(encrypted)
            val json = JSONObject(plain)
            UserSession(
                accessToken = json.getString("accessToken"),
                refreshToken = json.optStringOrNull("refreshToken"),
                userId = json.getString("userId"),
                email = json.optString("email"),
            ).also { if (SessionManager.current.value == null) SessionManager.onSaved(it) }
        } catch (_: Exception) {
            clearSession()
            null
        }
    }

    fun saveSession(session: UserSession) {
        SessionManager.onSaved(session)
        val json = JSONObject()
            .put("accessToken", session.accessToken)
            .put("refreshToken", session.refreshToken ?: JSONObject.NULL)
            .put("userId", session.userId)
            .put("email", session.email)
        try {
            prefs.edit().putString(KEY_SESSION, encrypt(json.toString())).apply()
        } catch (_: Exception) {
            // Si el Keystore falla en un dispositivo raro, la sesión vive solo en memoria.
        }
    }

    fun clearSession() {
        SessionManager.onCleared()
        prefs.edit().remove(KEY_SESSION).apply()
    }

    var mapStyle: String
        get() = prefs.getString(KEY_MAP_STYLE, "mercedes2013") ?: "mercedes2013"
        set(value) = prefs.edit().putString(KEY_MAP_STYLE, value).apply()

    var is3D: Boolean
        get() = prefs.getBoolean(KEY_IS_3D, false)
        set(value) = prefs.edit().putBoolean(KEY_IS_3D, value).apply()

    var mapColorProfilesJson: String
        get() = prefs.getString(KEY_MAP_COLOR_PROFILES, "[]") ?: "[]"
        set(value) = prefs.edit().putString(KEY_MAP_COLOR_PROFILES, value).apply()

    var mapColorProfileId: String?
        get() = prefs.getString(KEY_MAP_COLOR_PROFILE_ID, null)
        set(value) = prefs.edit().apply {
            if (value == null) remove(KEY_MAP_COLOR_PROFILE_ID) else putString(KEY_MAP_COLOR_PROFILE_ID, value)
        }.apply()

    var map3DImmersive: Boolean
        get() = prefs.getBoolean(KEY_MAP_3D_IMMERSIVE, false)
        set(value) = prefs.edit().putBoolean(KEY_MAP_3D_IMMERSIVE, value).apply()

    var mapMarkerSize: Float
        get() = MarkerSizing.normalizeMapMarkerSize(prefs.getFloat(KEY_MAP_MARKER_SIZE, 1f))
        set(value) = prefs.edit().putFloat(KEY_MAP_MARKER_SIZE, MarkerSizing.normalizeMapMarkerSize(value)).apply()

    var locationConsent: Boolean
        get() = prefs.getBoolean(KEY_LOCATION_CONSENT, false)
        set(value) = prefs.edit().putBoolean(KEY_LOCATION_CONSENT, value).apply()

    /** Envío de cierres inesperados; se decide en cada dispositivo. */
    var errorReportsEnabled: Boolean
        get() = prefs.getBoolean(KEY_ERROR_REPORTS, true)
        set(value) = prefs.edit().putBoolean(KEY_ERROR_REPORTS, value).apply()

    var notificationsEnabled: Boolean
        get() = prefs.getBoolean(KEY_NOTIFICATIONS_ENABLED, true)
        set(value) = prefs.edit().putBoolean(KEY_NOTIFICATIONS_ENABLED, value).apply()

    var language: String
        get() = prefs.getString(KEY_LANGUAGE, null)?.let { AppLocale.normalize(it) } ?: AppLocale.systemDefault()
        set(value) = prefs.edit().putString(KEY_LANGUAGE, AppLocale.normalize(value)).apply()

    fun hasStoredLanguage(): Boolean = prefs.contains(KEY_LANGUAGE)

    var lastNotifiedAt: String?
        get() = prefs.getString(KEY_LAST_NOTIFIED, null)
        set(value) = prefs.edit().putString(KEY_LAST_NOTIFIED, value).apply()

    var lastNotifiedUpdateCode: Int
        get() = prefs.getInt(KEY_LAST_NOTIFIED_UPDATE, 0)
        set(value) = prefs.edit().putInt(KEY_LAST_NOTIFIED_UPDATE, value).apply()

    var dismissedUpdateVersionCode: Int
        get() = prefs.getInt(KEY_DISMISSED_UPDATE_CODE, 0)
        set(value) = prefs.edit().putInt(KEY_DISMISSED_UPDATE_CODE, value).apply()

    var onboardingSeen: Boolean
        get() = prefs.getBoolean(KEY_ONBOARDING_SEEN, false)
        set(value) = prefs.edit().putBoolean(KEY_ONBOARDING_SEEN, value).apply()

    var lastSeenVersion: String?
        get() = prefs.getString(KEY_LAST_SEEN_VERSION, null)
        set(value) = prefs.edit().putString(KEY_LAST_SEEN_VERSION, value).apply()

    var lastAnnouncementCheckAt: Long
        get() = prefs.getLong(KEY_ANNOUNCEMENT_CHECK_AT, 0L)
        set(value) = prefs.edit().putLong(KEY_ANNOUNCEMENT_CHECK_AT, value).apply()

    // Vista de maniobra 2D
    var junctionMode: String
        get() = prefs.getString(KEY_JUNCTION_MODE, "split") ?: "split"
        set(value) = prefs.edit().putString(KEY_JUNCTION_MODE, value).apply()

    var junctionLayout: String
        get() = prefs.getString(KEY_JUNCTION_LAYOUT, "auto") ?: "auto"
        set(value) = prefs.edit().putString(KEY_JUNCTION_LAYOUT, value).apply()

    var junctionTrigger: String
        get() = prefs.getString(KEY_JUNCTION_TRIGGER, "all_maneuvers") ?: "all_maneuvers"
        set(value) = prefs.edit().putString(KEY_JUNCTION_TRIGGER, value).apply()

    var junctionDistanceM: Int
        get() = prefs.getInt(KEY_JUNCTION_DISTANCE, 200)
            .coerceIn(JunctionSettings.MIN_DISTANCE_M, JunctionSettings.MAX_DISTANCE_M)
        set(value) = prefs.edit().putInt(KEY_JUNCTION_DISTANCE, value.coerceIn(JunctionSettings.MIN_DISTANCE_M, JunctionSettings.MAX_DISTANCE_M)).apply()

    var junctionDuration: String
        get() = prefs.getString(KEY_JUNCTION_DURATION, "until_passed") ?: "until_passed"
        set(value) = prefs.edit().putString(KEY_JUNCTION_DURATION, value).apply()

    // Marcador del vehículo
    var markerPreset: String
        get() = prefs.getString(KEY_MARKER_PRESET, "arrow_red") ?: "arrow_red"
        set(value) = prefs.edit().putString(KEY_MARKER_PRESET, value).apply()

    var markerCustomPath: String?
        get() = prefs.getString(KEY_MARKER_CUSTOM_PATH, null)
        set(value) = prefs.edit().putString(KEY_MARKER_CUSTOM_PATH, value).apply()

    var markerLocalFile: String?
        get() = prefs.getString(KEY_MARKER_LOCAL_FILE, null)
        set(value) = prefs.edit().putString(KEY_MARKER_LOCAL_FILE, value).apply()

    var markerCustomUrl: String?
        get() = prefs.getString(KEY_MARKER_CUSTOM_URL, null)
        set(value) = prefs.edit().putString(KEY_MARKER_CUSTOM_URL, value).apply()

    var markerAnchor: String
        get() = prefs.getString(KEY_MARKER_ANCHOR, "center") ?: "center"
        set(value) = prefs.edit().putString(KEY_MARKER_ANCHOR, value).apply()

    var markerScale: Float
        get() = MarkerSizing.normalizeMarkerScale(prefs.getFloat(KEY_MARKER_SCALE, 1f))
        set(value) = prefs.edit().putFloat(KEY_MARKER_SCALE, MarkerSizing.normalizeMarkerScale(value)).apply()

    var markerRotation: Boolean
        get() = prefs.getBoolean(KEY_MARKER_ROTATION, true)
        set(value) = prefs.edit().putBoolean(KEY_MARKER_ROTATION, value).apply()

    // Voz
    var voiceLocale: String
        get() = prefs.getString(KEY_VOICE_LOCALE, null)
            ?: if (language == "en") "en_US" else "es_MX"
        set(value) = prefs.edit().putString(KEY_VOICE_LOCALE, value).apply()

    fun hasStoredVoiceLocale(): Boolean = prefs.contains(KEY_VOICE_LOCALE)

    var voiceVolume: Float
        get() = prefs.getFloat(KEY_VOICE_VOLUME, 0.9f).coerceIn(0f, 1f)
        set(value) = prefs.edit().putFloat(KEY_VOICE_VOLUME, value).apply()

    var voiceRate: Float
        get() = prefs.getFloat(KEY_VOICE_RATE, 1f).coerceIn(0.7f, 1.3f)
        set(value) = prefs.edit().putFloat(KEY_VOICE_RATE, value).apply()

    var ttsEngine: String?
        get() = prefs.getString(KEY_TTS_ENGINE, null)
        set(value) = prefs.edit().putString(KEY_TTS_ENGINE, value).apply()

    var voiceMuted: Boolean
        get() = prefs.getBoolean(KEY_VOICE_MUTED, false)
        set(value) = prefs.edit().putBoolean(KEY_VOICE_MUTED, value).apply()

    // Vehículo
    var truckHeightM: Double?
        get() = prefs.getString(KEY_TRUCK_HEIGHT, null)?.toDoubleOrNull()
        set(value) = prefs.edit().putString(KEY_TRUCK_HEIGHT, value?.toString()).apply()

    var truckWeightT: Double?
        get() = prefs.getString(KEY_TRUCK_WEIGHT, null)?.toDoubleOrNull()
        set(value) = prefs.edit().putString(KEY_TRUCK_WEIGHT, value?.toString()).apply()

    var truckWidthM: Double?
        get() = prefs.getString(KEY_TRUCK_WIDTH, null)?.toDoubleOrNull()
        set(value) = prefs.edit().putString(KEY_TRUCK_WIDTH, value?.toString()).apply()

    var truckLengthM: Double?
        get() = prefs.getString(KEY_TRUCK_LENGTH, null)?.toDoubleOrNull()
        set(value) = prefs.edit().putString(KEY_TRUCK_LENGTH, value?.toString()).apply()

    var ebikeRangeKm: Double?
        get() = prefs.getString(KEY_EBIKE_RANGE, null)?.toDoubleOrNull()
        set(value) = prefs.edit().putString(KEY_EBIKE_RANGE, value?.toString()).apply()

    // Accesibilidad
    var a11yTextLarge: Boolean
        get() = prefs.getBoolean(KEY_A11Y_TEXT_LARGE, false)
        set(value) = prefs.edit().putBoolean(KEY_A11Y_TEXT_LARGE, value).apply()

    var a11yHighContrast: Boolean
        get() = prefs.getBoolean(KEY_A11Y_HIGH_CONTRAST, false)
        set(value) = prefs.edit().putBoolean(KEY_A11Y_HIGH_CONTRAST, value).apply()

    var a11yReduceMotion: Boolean
        get() = prefs.getBoolean(KEY_A11Y_REDUCE_MOTION, false)
        set(value) = prefs.edit().putBoolean(KEY_A11Y_REDUCE_MOTION, value).apply()

    // Avisos / legal
    var twoFactorMethod: String
        get() = prefs.getString(KEY_TWO_FACTOR_METHOD, "none") ?: "none"
        set(value) = prefs.edit().putString(KEY_TWO_FACTOR_METHOD, value).apply()

    var legalAcceptanceSignature: String?
        get() = prefs.getString(KEY_LEGAL_SIGNATURE, null)
        set(value) = prefs.edit().putString(KEY_LEGAL_SIGNATURE, value).apply()

    // Ajustes pendientes de sincronizar
    var pendingSettingsJson: String?
        get() = prefs.getString(KEY_PENDING_SETTINGS, null)
        set(value) = prefs.edit().putString(KEY_PENDING_SETTINGS, value).apply()

    var forceUpdateDismissedVersion: String?
        get() = prefs.getString(KEY_FORCE_UPDATE_DISMISSED, null)
        set(value) = prefs.edit().putString(KEY_FORCE_UPDATE_DISMISSED, value).apply()

    fun removeMarkerCustom() {
        markerCustomPath = null
        markerLocalFile = null
        markerCustomUrl = null
    }

    private fun secretKey(): SecretKey {
        val keyStore = KeyStore.getInstance(KEYSTORE).apply { load(null) }
        (keyStore.getEntry(KEY_ALIAS, null) as? KeyStore.SecretKeyEntry)?.let { return it.secretKey }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE)
        generator.init(
            KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build(),
        )
        return generator.generateKey()
    }

    private fun encrypt(plain: String): String {
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, secretKey())
        val iv = cipher.iv
        val encrypted = cipher.doFinal(plain.toByteArray(Charsets.UTF_8))
        val combined = ByteArray(iv.size + encrypted.size)
        System.arraycopy(iv, 0, combined, 0, iv.size)
        System.arraycopy(encrypted, 0, combined, iv.size, encrypted.size)
        return Base64.encodeToString(combined, Base64.NO_WRAP)
    }

    private fun decrypt(value: String): String {
        val combined = Base64.decode(value, Base64.NO_WRAP)
        val ivSize = 12
        val iv = combined.copyOfRange(0, ivSize)
        val encrypted = combined.copyOfRange(ivSize, combined.size)
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.DECRYPT_MODE, secretKey(), GCMParameterSpec(128, iv))
        return String(cipher.doFinal(encrypted), Charsets.UTF_8)
    }

    companion object {
        private const val PREFS_NAME = "nortia.native.prefs"
        private const val KEY_SESSION = "session"
        private const val KEY_MAP_STYLE = "map.style"
        private const val KEY_MAP_COLOR_PROFILES = "map.color_profiles"
        private const val KEY_MAP_COLOR_PROFILE_ID = "map.color_profile_id"
        private const val KEY_LOCATION_CONSENT = "location.consent"
        private const val KEY_ERROR_REPORTS = "privacy.error_reports"
        private const val KEY_NOTIFICATIONS_ENABLED = "notifications.enabled"
        private const val KEY_LANGUAGE = "language"
        private const val KEY_LAST_NOTIFIED = "notifications.last_at"
        private const val KEY_LAST_NOTIFIED_UPDATE = "update.last_notified_code"
        private const val KEY_DISMISSED_UPDATE_CODE = "update.dismissed_code"
        private const val KEY_ONBOARDING_SEEN = "onboarding.seen"
        private const val KEY_IS_3D = "map.3d"
        private const val KEY_MAP_3D_IMMERSIVE = "map.3d.immersive"
        private const val KEY_MAP_MARKER_SIZE = "map.marker.size"
        private const val KEY_LAST_SEEN_VERSION = "versions.last_seen"
        private const val KEY_ANNOUNCEMENT_CHECK_AT = "announcements.last_check"
        private const val KEY_JUNCTION_MODE = "junction.mode"
        private const val KEY_JUNCTION_LAYOUT = "junction.layout"
        private const val KEY_JUNCTION_TRIGGER = "junction.trigger"
        private const val KEY_JUNCTION_DISTANCE = "junction.distance"
        private const val KEY_JUNCTION_DURATION = "junction.duration"
        private const val KEY_MARKER_PRESET = "marker.preset"
        private const val KEY_MARKER_CUSTOM_PATH = "marker.custom_path"
        private const val KEY_MARKER_LOCAL_FILE = "marker.local_file"
        private const val KEY_MARKER_CUSTOM_URL = "marker.custom_url"
        private const val KEY_MARKER_ANCHOR = "marker.anchor"
        private const val KEY_MARKER_SCALE = "marker.scale"
        private const val KEY_MARKER_ROTATION = "marker.rotation"
        private const val KEY_VOICE_LOCALE = "voice.locale"
        private const val KEY_VOICE_VOLUME = "voice.volume"
        private const val KEY_VOICE_RATE = "voice.rate"
        private const val KEY_TTS_ENGINE = "voice.tts_engine"
        private const val KEY_VOICE_MUTED = "voice.muted"
        private const val KEY_TRUCK_HEIGHT = "vehicle.truck.height"
        private const val KEY_TRUCK_WEIGHT = "vehicle.truck.weight"
        private const val KEY_TRUCK_WIDTH = "vehicle.truck.width"
        private const val KEY_TRUCK_LENGTH = "vehicle.truck.length"
        private const val KEY_EBIKE_RANGE = "vehicle.ebike.range"
        private const val KEY_A11Y_TEXT_LARGE = "a11y.text_large"
        private const val KEY_A11Y_HIGH_CONTRAST = "a11y.high_contrast"
        private const val KEY_A11Y_REDUCE_MOTION = "a11y.reduce_motion"
        private const val KEY_TWO_FACTOR_METHOD = "security.two_factor"
        private const val KEY_LEGAL_SIGNATURE = "legal.signature"
        private const val KEY_PENDING_SETTINGS = "settings.pending_sync"
        private const val KEY_FORCE_UPDATE_DISMISSED = "update.force_dismissed"
        private const val KEYSTORE = "AndroidKeyStore"
        private const val KEY_ALIAS = "nortia.session.key"
        private const val TRANSFORMATION = "AES/GCM/NoPadding"
    }
}

fun JSONObject.optStringOrNull(key: String): String? {
    if (!has(key) || isNull(key)) return null
    val value = optString(key)
    return value.ifEmpty { null }
}
