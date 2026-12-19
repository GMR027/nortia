package com.nortia.app.service

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.nortia.app.MainActivity
import com.nortia.app.R
import com.nortia.app.i18n.Strings

class NavigationForegroundService : Service() {
    private var wakeLock: PowerManager.WakeLock? = null
    private var currentTitle = "Nortia"
    private var currentText = "Nortia"

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        ensureChannel(this)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopSelf()
                return START_NOT_STICKY
            }
            ACTION_UPDATE -> {
                currentTitle = intent.getStringExtra(EXTRA_TITLE) ?: currentTitle
                currentText = intent.getStringExtra(EXTRA_TEXT) ?: currentText
                startOrUpdateForeground()
            }
            else -> {
                currentTitle = intent?.getStringExtra(EXTRA_TITLE) ?: "Nortia"
                currentText = intent?.getStringExtra(EXTRA_TEXT) ?: Strings.tr("Sesión activa")
                acquireWakeLock()
                startOrUpdateForeground()
            }
        }
        return START_STICKY
    }

    private fun buildNotification(): Notification {
        val openIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pending = PendingIntent.getActivity(
            this,
            4101,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(currentTitle)
            .setContentText(currentText)
            .setStyle(NotificationCompat.BigTextStyle().bigText(currentText))
            .setContentIntent(pending)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_NAVIGATION)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setColor(0xFFF2C200.toInt())
            .build()
    }

    private fun startOrUpdateForeground() {
        val notification = buildNotification()
        val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION
        } else 0
        try {
            ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, type)
        } catch (_: Exception) {
            try {
                startForeground(NOTIFICATION_ID, notification)
            } catch (_: Exception) {
            }
        }
    }

    @SuppressLint("WakelockTimeout")
    private fun acquireWakeLock() {
        if (wakeLock?.isHeld == true) return
        try {
            val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "nortia:foreground").apply {
                setReferenceCounted(false)
                acquire()
            }
        } catch (_: Exception) {
        }
    }

    override fun onDestroy() {
        try {
            if (wakeLock?.isHeld == true) wakeLock?.release()
        } catch (_: Exception) {
        }
        wakeLock = null
        super.onDestroy()
    }

    companion object {
        const val CHANNEL_ID = "nortia_foreground"
        const val NOTIFICATION_ID = 4102
        const val ACTION_START = "com.nortia.app.action.START_FOREGROUND"
        const val ACTION_UPDATE = "com.nortia.app.action.UPDATE_FOREGROUND"
        const val ACTION_STOP = "com.nortia.app.action.STOP_FOREGROUND"
        const val EXTRA_TITLE = "title"
        const val EXTRA_TEXT = "text"

        fun ensureChannel(context: Context) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
            val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val channel = NotificationChannel(
                CHANNEL_ID,
                Strings.tr("Navegación y recorridos"),
                NotificationManager.IMPORTANCE_LOW,
            ).apply {
                description = Strings.tr("Mantiene activa la ubicación con la pantalla apagada.")
                setShowBadge(false)
            }
            manager.createNotificationChannel(channel)
        }

        private fun intent(context: Context, action: String, title: String?, text: String?): Intent =
            Intent(context, NavigationForegroundService::class.java).apply {
                this.action = action
                if (title != null) putExtra(EXTRA_TITLE, title)
                if (text != null) putExtra(EXTRA_TEXT, text)
            }

        fun start(context: Context, title: String, text: String) {
            ensureChannel(context)
            try {
                ContextCompat.startForegroundService(
                    context,
                    intent(context, ACTION_START, title, text),
                )
            } catch (_: Exception) {
            }
        }

        fun update(context: Context, title: String, text: String) {
            ensureChannel(context)
            try {
                ContextCompat.startForegroundService(
                    context,
                    intent(context, ACTION_UPDATE, title, text),
                )
            } catch (_: Exception) {
            }
        }

        fun stop(context: Context) {
            try {
                context.startService(intent(context, ACTION_STOP, null, null))
            } catch (_: Exception) {
                try {
                    context.stopService(Intent(context, NavigationForegroundService::class.java))
                } catch (_: Exception) {
                }
            }
        }
    }
}
