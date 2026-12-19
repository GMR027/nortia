package com.nortia.app.data

import org.json.JSONObject
import java.net.URLEncoder

/**
 * Actualización Android disponible publicada en app_versions y Storage.
 * `required` solo puede ser true tras una comprobación válida del servidor.
 */
data class AppUpdateInfo(
    val versionInfo: AppVersionInfo,
    val versionCode: Int,
    val apkPath: String,
    val sha256: String,
    val sizeBytes: Long,
    val required: Boolean,
) {
    val version: String get() = versionInfo.version

    fun localizedNotes(language: String): String = versionInfo.localizedNotes(language)
    fun localizedChangelog(language: String): String? = versionInfo.localizedChangelog(language)

    fun toJson(): String = JSONObject()
        .put("id", versionInfo.id)
        .put("version", versionInfo.version)
        .put("versionCode", versionCode)
        .put("apkPath", apkPath)
        .put("sha256", sha256)
        .put("sizeBytes", sizeBytes)
        .put("required", required)
        .put("notesEs", versionInfo.notesEs ?: JSONObject.NULL)
        .put("notesEn", versionInfo.notesEn ?: JSONObject.NULL)
        .put("changelogMd", versionInfo.changelogMd ?: JSONObject.NULL)
        .put("changelogMdEn", versionInfo.changelogMdEn ?: JSONObject.NULL)
        .put("releasedAt", versionInfo.releasedAt)
        .toString()

    companion object {
        fun fromJson(raw: String): AppUpdateInfo? = try {
            val json = JSONObject(raw)
            val code = json.optInt("versionCode", 0)
            val version = json.optString("version")
            val path = json.optString("apkPath")
            val sha = json.optString("sha256")
            val size = json.optLong("sizeBytes", 0L)
            if (code <= 0 || version.isBlank() || path.isBlank() || !UpdateRules.isValidSha256(sha) || size <= 0L) {
                null
            } else {
                val versionInfo = AppVersionInfo(
                    id = json.optString("id"),
                    version = version,
                    notesEs = json.optStringOrNull("notesEs"),
                    notesEn = json.optStringOrNull("notesEn"),
                    changelogMd = json.optStringOrNull("changelogMd"),
                    changelogMdEn = json.optStringOrNull("changelogMdEn"),
                    releasedAt = json.optString("releasedAt"),
                    androidVersionCode = code,
                    androidApkPath = path,
                    androidApkSha256 = sha,
                    androidApkSizeBytes = size,
                )
                AppUpdateInfo(
                    versionInfo = versionInfo,
                    versionCode = code,
                    apkPath = path,
                    sha256 = sha,
                    sizeBytes = size,
                    required = json.optBoolean("required", false),
                )
            }
        } catch (_: Exception) {
            null
        }
    }
}

sealed interface UpdateDownloadState {
    data object Idle : UpdateDownloadState

    data class Downloading(
        val versionCode: Int,
        val version: String,
        val downloadedBytes: Long,
        val totalBytes: Long,
    ) : UpdateDownloadState {
        val fraction: Float
            get() = if (totalBytes > 0L) (downloadedBytes.toFloat() / totalBytes.toFloat()).coerceIn(0f, 1f) else 0f
    }

    data class Verifying(val versionCode: Int, val version: String) : UpdateDownloadState

    data class Ready(val info: AppUpdateInfo, val filePath: String) : UpdateDownloadState

    data class Failed(val versionCode: Int, val version: String, val error: String) : UpdateDownloadState
}

/**
 * Reglas puras del actualizador (sin Android) para poder probarlas con JUnit.
 */
object UpdateRules {
    private val SHA256_REGEX = Regex("^[0-9a-f]{64}$")

    fun isValidSha256(value: String?): Boolean = value != null && SHA256_REGEX.matches(value)

    /**
     * Elige la actualización Android más reciente disponible.
     * Solo exige actualización cuando hay un APK válido que satisface el
     * versionCode mínimo publicado; sin comprobación válida no se fuerza nada.
     */
    fun selectUpdate(
        currentVersionCode: Int,
        versions: List<AppVersionInfo>,
        settings: VersionSettings?,
    ): AppUpdateInfo? {
        val candidates = versions.filter { info ->
            val code = info.androidVersionCode
            val size = info.androidApkSizeBytes
            code != null && code > 0 &&
                !info.androidApkPath.isNullOrBlank() &&
                isValidSha256(info.androidApkSha256) &&
                size != null && size > 0L
        }.sortedByDescending { it.androidVersionCode ?: 0 }

        val minCode = settings?.minSupportedAndroidVersionCode
        val thresholdActive = minCode != null && currentVersionCode < minCode
        val candidate = candidates.firstOrNull { (it.androidVersionCode ?: 0) > currentVersionCode } ?: return null
        val code = candidate.androidVersionCode ?: return null
        return AppUpdateInfo(
            versionInfo = candidate,
            versionCode = code,
            apkPath = candidate.androidApkPath.orEmpty(),
            sha256 = candidate.androidApkSha256.orEmpty(),
            sizeBytes = candidate.androidApkSizeBytes ?: 0L,
            required = thresholdActive && code >= minCode!!,
        )
    }

    fun apkPublicUrl(supabaseUrl: String, apkPath: String): String {
        val encoded = apkPath.trim('/').split('/').joinToString("/") { segment ->
            URLEncoder.encode(segment, "UTF-8").replace("+", "%20")
        }
        return "${supabaseUrl.trimEnd('/')}/storage/v1/object/public/app-releases/$encoded"
    }
}
