package com.nortia.app.worker

import android.Manifest
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.nortia.app.BuildConfig
import com.nortia.app.R
import com.nortia.app.data.ApiClient
import com.nortia.app.data.AppUpdateInfo
import com.nortia.app.data.SessionStore
import com.nortia.app.data.UpdateRules
import com.nortia.app.i18n.AppLocale
import com.nortia.app.i18n.Strings
import com.nortia.app.update.UpdateManager
import java.util.concurrent.TimeUnit

class UpdateCheckWorker(
    appContext: Context,
    params: WorkerParameters,
) : CoroutineWorker(appContext, params) {
    override suspend fun doWork(): Result {
        val store = SessionStore(applicationContext)
        AppLocale.current = store.language
        return try {
            val versions = ApiClient.fetchAppVersions()
            val settings = ApiClient.fetchVersionSettings()
            val update = UpdateRules.selectUpdate(BuildConfig.VERSION_CODE, versions, settings) ?: return Result.success()
            if (!store.notificationsEnabled) return Result.success()
            if (store.lastNotifiedUpdateCode == update.versionCode) return Result.success()
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                ContextCompat.checkSelfPermission(applicationContext, Manifest.permission.POST_NOTIFICATIONS) !=
                PackageManager.PERMISSION_GRANTED
            ) {
                return Result.success()
            }
            notifyUpdate(update)
            store.lastNotifiedUpdateCode = update.versionCode
            Result.success()
        } catch (_: Exception) {
            Result.retry()
        }
    }

    private fun notifyUpdate(update: AppUpdateInfo) {
        UpdateManager.ensureChannel(applicationContext)
        val language = AppLocale.current
        val title = if (update.required) {
            Strings.trfIn(language, "Actualización obligatoria de Nortia {0}", update.version)
        } else {
            Strings.tr(language, "Actualización de Nortia disponible")
        }
        val body = if (update.required) {
            Strings.trfIn(language, "Tu versión ya no es compatible. Instala Nortia {0} para continuar.", update.version)
        } else {
            Strings.trfIn(language, "La versión {0} está lista para descargar e instalar.", update.version)
        }
        val pending = PendingIntent.getActivity(
            applicationContext,
            UPDATE_NOTIFICATION_ID,
            UpdateManager.openUpdaterIntent(applicationContext),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val notification = NotificationCompat.Builder(applicationContext, UpdateManager.CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setContentIntent(pending)
            .setColor(0xFFF2C200.toInt())
            .setPriority(if (update.required) NotificationCompat.PRIORITY_HIGH else NotificationCompat.PRIORITY_DEFAULT)
            .build()
        try {
            NotificationManagerCompat.from(applicationContext).notify(UPDATE_NOTIFICATION_ID, notification)
        } catch (_: SecurityException) {
        }
    }

    companion object {
        const val WORK_NAME = "nortia-update-check"
        const val ONE_SHOT_WORK_NAME = "nortia-update-check-now"
        const val UPDATE_NOTIFICATION_ID = 7103

        fun schedule(context: Context) {
            UpdateManager.ensureChannel(context)
            val request = PeriodicWorkRequestBuilder<UpdateCheckWorker>(6, TimeUnit.HOURS)
                .setConstraints(
                    Constraints.Builder()
                        .setRequiredNetworkType(NetworkType.CONNECTED)
                        .build(),
                )
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
                .build()
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                WORK_NAME,
                ExistingPeriodicWorkPolicy.KEEP,
                request,
            )
        }

        fun checkNow(context: Context) {
            UpdateManager.ensureChannel(context)
            val request = OneTimeWorkRequestBuilder<UpdateCheckWorker>()
                .setConstraints(
                    Constraints.Builder()
                        .setRequiredNetworkType(NetworkType.CONNECTED)
                        .build(),
                )
                .build()
            WorkManager.getInstance(context).enqueueUniqueWork(
                ONE_SHOT_WORK_NAME,
                ExistingWorkPolicy.REPLACE,
                request,
            )
        }

        fun cancel(context: Context) {
            WorkManager.getInstance(context).cancelUniqueWork(WORK_NAME)
            WorkManager.getInstance(context).cancelUniqueWork(ONE_SHOT_WORK_NAME)
        }
    }
}
