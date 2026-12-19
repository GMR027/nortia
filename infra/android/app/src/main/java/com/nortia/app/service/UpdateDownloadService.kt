package com.nortia.app.service

import android.app.Notification
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.SystemClock
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.nortia.app.R
import com.nortia.app.data.AppUpdateInfo
import com.nortia.app.data.AppConfig
import com.nortia.app.i18n.Strings
import com.nortia.app.update.ApkPackageVerifier
import com.nortia.app.update.UpdateManager
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.io.FileInputStream
import java.security.MessageDigest
import java.util.concurrent.TimeUnit

/**
 * Descarga en primer plano (dataSync) el APK publicado, con progreso en la
 * notificación y verificación SHA-256 + tamaño + paquete + versión + firma.
 */
class UpdateDownloadService : Service() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var job: Job? = null
    private var activeInfo: AppUpdateInfo? = null
    private var completed = false

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        UpdateManager.ensureChannel(this)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val info = intent?.takeIf { it.action == ACTION_START }
            ?.getStringExtra(EXTRA_INFO_JSON)
            ?.let { AppUpdateInfo.fromJson(it) }
        if (info == null) {
            stopSelf()
            return START_NOT_STICKY
        }
        UpdateManager.onDownloadStarted(this, info)
        activeInfo = info
        completed = false
        val initial = UpdateManager.buildProgressNotification(this, info, 0, 0L)
        val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
        } else {
            0
        }
        try {
            ServiceCompat.startForeground(this, UpdateManager.DOWNLOAD_NOTIFICATION_ID, initial, type)
        } catch (_: Exception) {
            activeInfo = null
            completed = true
            UpdateManager.onDownloadFailed(
                this,
                info,
                Strings.tr("No pudimos iniciar la descarga de la actualización."),
            )
            stopSelf()
            return START_NOT_STICKY
        }
        job?.cancel()
        job = scope.launch { performDownload(info) }
        return START_NOT_STICKY
    }

    private suspend fun performDownload(info: AppUpdateInfo) {
        val part = UpdateManager.partFile(this, info.versionCode)
        val target = UpdateManager.apkFile(this, info.versionCode)
        try {
            part.parentFile?.mkdirs()
            if (part.exists()) part.delete()
            if (target.exists()) target.delete()
            val url = UpdateManager.apkPublicUrl(this, info)
            val request = Request.Builder()
                .url(url)
                .header("Accept", "application/vnd.android.package-archive, application/octet-stream")
                .header("User-Agent", "NortiaAndroid/${AppConfig.APP_VERSION_NAME}")
                .build()
            val response = client.newCall(request).execute()
            response.use { res ->
                if (!res.isSuccessful) {
                    throw IllegalStateException(Strings.trf("El servidor respondió con error {0}.", res.code))
                }
                val body = res.body ?: throw IllegalStateException(Strings.tr("La respuesta de descarga está vacía."))
                val contentLength = body.contentLength()
                if (contentLength > 0 && contentLength != info.sizeBytes) {
                    throw IllegalStateException(Strings.tr("El tamaño publicado del APK no coincide con la descarga."))
                }
                var downloaded = 0L
                var lastUpdateAt = 0L
                var lastPercent = -1
                body.byteStream().use { input ->
                    part.outputStream().use { output ->
                        val buffer = ByteArray(64 * 1024)
                        while (true) {
                            val read = input.read(buffer)
                            if (read <= 0) break
                            downloaded += read
                            if (downloaded > info.sizeBytes) {
                                throw IllegalStateException(Strings.tr("La descarga superó el tamaño publicado del APK."))
                            }
                            output.write(buffer, 0, read)
                            val percent = ((downloaded * 100L) / info.sizeBytes).toInt().coerceIn(0, 99)
                            val now = SystemClock.elapsedRealtime()
                            if (now - lastUpdateAt >= 200L || percent != lastPercent) {
                                lastUpdateAt = now
                                lastPercent = percent
                                publishProgress(info, downloaded, percent)
                            }
                        }
                    }
                }
                if (downloaded != info.sizeBytes) {
                    throw IllegalStateException(Strings.tr("La descarga está incompleta. Inténtalo de nuevo."))
                }
            }
            UpdateManager.onVerifying(info)
            publishNotification(UpdateManager.buildVerifyingNotification(this, info))

            val actualSha = sha256(part)
            if (!actualSha.equals(info.sha256, ignoreCase = true)) {
                throw IllegalStateException(Strings.tr("El archivo descargado no coincide con la firma SHA-256 publicada."))
            }
            if (target.exists()) target.delete()
            if (!part.renameTo(target)) {
                part.copyTo(target, overwrite = true)
                part.delete()
            }
            val verifyError = ApkPackageVerifier.verify(this, target, info)
            if (verifyError != null) {
                target.delete()
                throw IllegalStateException(Strings.tr(verifyError))
            }
            UpdateManager.onReady(this, info, target)
            completed = true
            activeInfo = null
            finishForeground()
            stopSelf()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            runCatching { part.delete() }
            runCatching { target.delete() }
            val message = if (e is IllegalStateException && !e.message.isNullOrBlank()) {
                e.message!!
            } else {
                Strings.tr("No pudimos descargar la actualización. Revisa tu conexión.")
            }
            UpdateManager.onDownloadFailed(this, info, message)
            notifyFailure(info, message)
            completed = true
            activeInfo = null
            finishForeground()
            stopSelf()
        }
    }

    private fun publishProgress(info: AppUpdateInfo, downloaded: Long, percent: Int) {
        UpdateManager.onDownloadProgress(info, downloaded, info.sizeBytes)
        publishNotification(UpdateManager.buildProgressNotification(this, info, percent, downloaded))
    }

    private fun publishNotification(notification: Notification) {
        try {
            NotificationManagerCompat.from(this).notify(UpdateManager.DOWNLOAD_NOTIFICATION_ID, notification)
        } catch (_: SecurityException) {
        }
    }

    private fun notifyFailure(info: AppUpdateInfo, message: String) {
        try {
            val notification = NotificationCompat.Builder(this, UpdateManager.CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_notification)
                .setContentTitle(Strings.tr("No se pudo actualizar"))
                .setContentText(message)
                .setStyle(NotificationCompat.BigTextStyle().bigText(message))
                .setAutoCancel(true)
                .setContentIntent(
                    android.app.PendingIntent.getActivity(
                        this,
                        UpdateManager.COMPLETE_NOTIFICATION_ID,
                        UpdateManager.openUpdaterIntent(this),
                        android.app.PendingIntent.FLAG_UPDATE_CURRENT or android.app.PendingIntent.FLAG_IMMUTABLE,
                    ),
                )
                .setColor(0xFFF2C200.toInt())
                .build()
            NotificationManagerCompat.from(this).notify(UpdateManager.COMPLETE_NOTIFICATION_ID, notification)
        } catch (_: SecurityException) {
        } catch (_: Exception) {
        }
    }

    private fun finishForeground() {
        try {
            ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        } catch (_: Exception) {
        }
    }

    override fun onDestroy() {
        job?.cancel()
        val info = activeInfo
        if (!completed && info != null) {
            UpdateManager.onDownloadFailed(this, info, Strings.tr("La descarga se interrumpió."))
        }
        scope.cancel()
        super.onDestroy()
    }

    private fun sha256(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        FileInputStream(file).use { input ->
            val buffer = ByteArray(64 * 1024)
            while (true) {
                val read = input.read(buffer)
                if (read <= 0) break
                digest.update(buffer, 0, read)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(it) }
    }

    companion object {
        const val ACTION_START = "com.nortia.app.action.UPDATE_DOWNLOAD"
        const val EXTRA_INFO_JSON = "update_info_json"

        private val client: OkHttpClient = OkHttpClient.Builder()
            .connectTimeout(20, TimeUnit.SECONDS)
            .readTimeout(60, TimeUnit.SECONDS)
            .writeTimeout(30, TimeUnit.SECONDS)
            .build()

        fun start(context: Context, info: AppUpdateInfo): Boolean {
            return try {
                UpdateManager.ensureChannel(context)
                val intent = Intent(context, UpdateDownloadService::class.java).apply {
                    action = ACTION_START
                    putExtra(EXTRA_INFO_JSON, info.toJson())
                }
                ContextCompat.startForegroundService(context, intent)
                true
            } catch (_: Exception) {
                false
            }
        }
    }
}
