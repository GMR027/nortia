package com.nortia.app.update

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import com.nortia.app.BuildConfig
import com.nortia.app.MainActivity
import com.nortia.app.R
import com.nortia.app.data.AppUpdateInfo
import com.nortia.app.data.UpdateDownloadState
import com.nortia.app.i18n.AppLocale
import com.nortia.app.i18n.Strings
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import java.io.File
import java.util.Locale

/**
 * Estado y utilidades compartidas del actualizador APK interno.
 * La descarga ocurre en UpdateDownloadService y aquí se conserva el resultado
 * verificado para abrir el instalador del sistema mediante FileProvider.
 */
object UpdateManager {
    const val CHANNEL_ID = "nortia_updates"
    const val DOWNLOAD_NOTIFICATION_ID = 7101
    const val COMPLETE_NOTIFICATION_ID = 7102
    const val EXTRA_OPEN_UPDATER = "com.nortia.app.extra.OPEN_UPDATER"

    private const val PREFS_NAME = "nortia.update"
    private const val KEY_READY_META = "ready_meta"
    private const val KEY_READY_PATH = "ready_path"

    private val _state = MutableStateFlow<UpdateDownloadState>(UpdateDownloadState.Idle)
    val state: StateFlow<UpdateDownloadState> = _state

    fun updatesDir(context: Context): File = File(context.applicationContext.filesDir, "updates").apply { mkdirs() }

    fun apkFile(context: Context, versionCode: Int): File = File(updatesDir(context), "nortia-$versionCode.apk")

    fun partFile(context: Context, versionCode: Int): File = File(updatesDir(context), "nortia-$versionCode.apk.part")

    fun apkPublicUrl(context: Context, info: AppUpdateInfo): String =
        com.nortia.app.data.UpdateRules.apkPublicUrl(com.nortia.app.data.AppConfig.SUPABASE_URL, info.apkPath)

    fun init(context: Context) {
        ensureChannel(context)
        val ready = loadReady(context)
        // Si la app ya se actualizó a esa versión (o a una más nueva), el APK
        // descargado ya no es necesario: se limpia junto con su aviso.
        val pending = ready?.takeIf { it.first.versionCode > BuildConfig.VERSION_CODE }
        if (ready != null && pending == null) {
            clearReadyPrefs(context)
            cancelCompleteNotification(context)
        }
        cleanupFiles(context, keepName = pending?.second?.name)
        _state.value = if (pending != null) {
            UpdateDownloadState.Ready(pending.first, pending.second.absolutePath)
        } else {
            UpdateDownloadState.Idle
        }
    }

    private fun prefs(context: Context) =
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    private fun loadReady(context: Context): Pair<AppUpdateInfo, File>? {
        val prefs = prefs(context)
        val meta = prefs.getString(KEY_READY_META, null) ?: return null
        val path = prefs.getString(KEY_READY_PATH, null) ?: return null
        val info = AppUpdateInfo.fromJson(meta) ?: run {
            clearReadyPrefs(context)
            return null
        }
        val file = File(path)
        val dir = updatesDir(context).canonicalFile
        val canonical = try { file.canonicalFile } catch (_: Exception) { null }
        if (canonical == null || canonical.parentFile != dir || !canonical.exists() || canonical.length() != info.sizeBytes) {
            clearReadyPrefs(context)
            return null
        }
        return info to canonical
    }

    private fun clearReadyPrefs(context: Context) {
        prefs(context).edit().remove(KEY_READY_META).remove(KEY_READY_PATH).apply()
    }

    private fun cleanupFiles(context: Context, keepName: String?) {
        val dir = updatesDir(context)
        dir.listFiles()?.forEach { file ->
            if (file.isFile && file.name != keepName) {
                runCatching { file.delete() }
            }
        }
    }

    fun onDownloadStarted(context: Context, info: AppUpdateInfo) {
        ensureChannel(context)
        clearReadyPrefs(context)
        cleanupFiles(context, keepName = null)
        cancelCompleteNotification(context)
        _state.value = UpdateDownloadState.Downloading(
            versionCode = info.versionCode,
            version = info.version,
            downloadedBytes = 0L,
            totalBytes = info.sizeBytes,
        )
    }

    fun onDownloadProgress(info: AppUpdateInfo, downloadedBytes: Long, totalBytes: Long) {
        _state.value = UpdateDownloadState.Downloading(
            versionCode = info.versionCode,
            version = info.version,
            downloadedBytes = downloadedBytes,
            totalBytes = totalBytes,
        )
    }

    fun onVerifying(info: AppUpdateInfo) {
        _state.value = UpdateDownloadState.Verifying(info.versionCode, info.version)
    }

    fun onReady(context: Context, info: AppUpdateInfo, file: File) {
        cleanupFiles(context, keepName = file.name)
        prefs(context).edit()
            .putString(KEY_READY_META, info.toJson())
            .putString(KEY_READY_PATH, file.absolutePath)
            .apply()
        _state.value = UpdateDownloadState.Ready(info, file.absolutePath)
        notifyDownloadComplete(context, info)
    }

    fun onDownloadFailed(context: Context, info: AppUpdateInfo, message: String) {
        _state.value = UpdateDownloadState.Failed(info.versionCode, info.version, message)
    }

    fun hasReadyUpdate(code: Int): Boolean {
        val ready = _state.value as? UpdateDownloadState.Ready ?: return false
        return ready.info.versionCode == code && File(ready.filePath).exists()
    }

    fun canInstall(context: Context): Boolean =
        context.packageManager.canRequestPackageInstalls()

    fun unknownSourcesIntent(context: Context): Intent =
        Intent(
            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
            Uri.parse("package:${context.packageName}"),
        ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

    fun installApk(context: Context): Boolean {
        val ready = _state.value as? UpdateDownloadState.Ready ?: return false
        val file = File(ready.filePath)
        if (!file.exists() || !canInstall(context)) return false
        return try {
            val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                clipData = android.content.ClipData.newRawUri("apk", uri)
            }
            context.startActivity(intent)
            true
        } catch (_: Exception) {
            false
        }
    }

    fun openUpdaterIntent(context: Context): Intent =
        Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra(EXTRA_OPEN_UPDATER, true)
        }

    fun ensureChannel(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val language = AppLocale.current
        val channel = NotificationChannel(
            CHANNEL_ID,
            Strings.tr(language, "Actualizaciones de Nortia"),
            NotificationManager.IMPORTANCE_DEFAULT,
        ).apply {
            description = Strings.tr(language, "Descargas e instalación de nuevas versiones de la app.")
            setShowBadge(true)
        }
        manager.createNotificationChannel(channel)
    }

    fun buildProgressNotification(
        context: Context,
        info: AppUpdateInfo,
        percent: Int,
        downloadedBytes: Long,
    ): Notification {
        ensureChannel(context)
        return NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(Strings.trf("Descargando Nortia {0}", info.version))
            .setContentText(
                Strings.trf(
                    "{0}% · {1} de {2}",
                    percent.coerceIn(0, 100),
                    formatSize(downloadedBytes),
                    formatSize(info.sizeBytes),
                ),
            )
            .setProgress(100, percent.coerceIn(0, 100), false)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setContentIntent(
                PendingIntent.getActivity(
                    context,
                    DOWNLOAD_NOTIFICATION_ID,
                    openUpdaterIntent(context),
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
                ),
            )
            .setColor(0xFFF2C200.toInt())
            .build()
    }

    fun buildVerifyingNotification(context: Context, info: AppUpdateInfo): Notification {
        ensureChannel(context)
        return NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(Strings.tr("Verificando actualización"))
            .setContentText(Strings.trf("Comprobando integridad y firma de Nortia {0}…", info.version))
            .setProgress(0, 0, true)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setContentIntent(
                PendingIntent.getActivity(
                    context,
                    DOWNLOAD_NOTIFICATION_ID,
                    openUpdaterIntent(context),
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
                ),
            )
            .setColor(0xFFF2C200.toInt())
            .build()
    }

    private fun notifyDownloadComplete(context: Context, info: AppUpdateInfo) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            return
        }
        ensureChannel(context)
        val pending = PendingIntent.getActivity(
            context,
            COMPLETE_NOTIFICATION_ID,
            openUpdaterIntent(context),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val notification = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(Strings.tr("Actualización lista"))
            .setContentText(Strings.trf("Nortia {0} está lista para instalar. Toca para continuar.", info.version))
            .setStyle(
                NotificationCompat.BigTextStyle().bigText(
                    Strings.trf("Nortia {0} está lista para instalar. Toca para continuar.", info.version),
                ),
            )
            .setAutoCancel(true)
            .setContentIntent(pending)
            .setColor(0xFFF2C200.toInt())
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .build()
        try {
            NotificationManagerCompat.from(context).notify(COMPLETE_NOTIFICATION_ID, notification)
        } catch (_: SecurityException) {
        }
    }

    fun cancelCompleteNotification(context: Context) {
        try {
            NotificationManagerCompat.from(context).cancel(COMPLETE_NOTIFICATION_ID)
        } catch (_: Exception) {
        }
    }

    fun formatSize(bytes: Long): String {
        if (bytes < 1024L * 1024L) return String.format(Locale.US, "%.1f KB", bytes / 1024.0)
        return String.format(Locale.US, "%.1f MB", bytes / (1024.0 * 1024.0))
    }
}
