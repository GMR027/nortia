package com.nortia.app.worker

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.work.Constraints
import com.nortia.app.MainActivity
import com.nortia.app.R
import com.nortia.app.data.ApiClient
import com.nortia.app.data.AppNotification
import com.nortia.app.data.SessionStore
import com.nortia.app.i18n.AppLocale
import com.nortia.app.i18n.Strings
import com.nortia.app.update.UpdateManager
import java.time.OffsetDateTime
import java.util.concurrent.TimeUnit

class NotificationWorker(
    appContext: Context,
    params: WorkerParameters,
) : CoroutineWorker(appContext, params) {
    override suspend fun doWork(): Result {
        val store = SessionStore(applicationContext)
        AppLocale.current = store.language
        if (!store.notificationsEnabled) return Result.success()
        var session = store.loadSession() ?: return Result.success()
        return try {
            try {
                val refreshed = ApiClient.refreshSession(session)
                if (refreshed != null) {
                    store.saveSession(refreshed)
                    session = refreshed
                }
            } catch (_: Exception) {
            }
            val items = ApiClient.fetchNotifications(session.accessToken, session.userId)
            val unread = items.filter { it.readAt == null }
            val last = store.lastNotifiedAt
            if (last == null) {
                unread.maxByOrNull { it.createdAt }?.let { store.lastNotifiedAt = it.createdAt }
                return Result.success()
            }
            val lastMillis = parseTime(last)
            val newItems = unread.filter { parseTime(it.createdAt) > lastMillis }
            for (item in newItems.sortedBy { it.createdAt }) {
                notifyUser(
                    store,
                    item,
                    item.localizedTitle(store.language),
                    item.localizedBody(store.language),
                )
            }
            if (newItems.isNotEmpty()) {
                store.lastNotifiedAt = newItems.maxByOrNull { it.createdAt }?.createdAt ?: last
            }
            Result.success()
        } catch (_: Exception) {
            Result.retry()
        }
    }

    private fun parseTime(value: String): Long = try {
        OffsetDateTime.parse(value).toInstant().toEpochMilli()
    } catch (_: Exception) {
        0L
    }

    private fun notifyUser(store: SessionStore, item: AppNotification, title: String, body: String) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(applicationContext, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            return
        }
        ensureChannel(applicationContext)
        val isUpdater = item.action == "update_android"
        val intent = if (isUpdater) {
            UpdateManager.openUpdaterIntent(applicationContext)
        } else {
            Intent(applicationContext, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
        }
        val pending = PendingIntent.getActivity(
            applicationContext,
            title.hashCode(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val notification = NotificationCompat.Builder(applicationContext, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setContentIntent(pending)
            .setColor(0xFFF2C200.toInt())
            .build()
        try {
            NotificationManagerCompat.from(applicationContext).notify(title.hashCode(), notification)
            if (isUpdater && item.versionCode != null) {
                store.lastNotifiedUpdateCode = item.versionCode
            }
        } catch (_: SecurityException) {
        }
    }

    companion object {
        const val CHANNEL_ID = "nortia_notifications"

        fun ensureChannel(context: Context) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
            val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val channel = NotificationChannel(
                CHANNEL_ID,
                Strings.tr("Avisos de Nortia"),
                NotificationManager.IMPORTANCE_DEFAULT,
            ).apply { description = Strings.tr("Novedades, avisos y actividad de tu cuenta.") }
            manager.createNotificationChannel(channel)
        }

        fun schedule(context: Context) {
            ensureChannel(context)
            val request = PeriodicWorkRequestBuilder<NotificationWorker>(15, TimeUnit.MINUTES)
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .build()
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                "nortia-notifications",
                ExistingPeriodicWorkPolicy.KEEP,
                request,
            )
        }

        fun cancel(context: Context) {
            WorkManager.getInstance(context).cancelUniqueWork("nortia-notifications")
        }
    }
}
