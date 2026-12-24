package com.nortia.app.service

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.location.Location
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.nortia.app.MainActivity
import com.nortia.app.R
import com.nortia.app.data.FinishedRecording
import com.nortia.app.data.GeoPoint
import com.nortia.app.data.LocationHelper
import com.nortia.app.data.TrackRecorder
import com.nortia.app.data.TrackRecorderStatus
import com.nortia.app.data.TrackStore
import com.nortia.app.data.TrackWaypoint
import com.nortia.app.data.parseElevationProfile
import com.nortia.app.data.parseWaypoints
import com.nortia.app.i18n.Strings
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import org.json.JSONObject
import java.util.Locale

data class TrackRecordingSnapshot(
    val status: TrackRecorderStatus = TrackRecorderStatus.IDLE,
    val points: Int = 0,
    val distanceM: Double = 0.0,
    val elapsedS: Int = 0,
    val ascentM: Double = 0.0,
    val elevation: Double? = null,
    val gpsMode: String = "high",
    val waypoints: List<TrackWaypoint> = emptyList(),
    val name: String = "",
    val mode: String = "walk",
    val recovered: Boolean = false,
)

/**
 * Servicio en primer plano dueño de la sesión GPS de grabación de recorridos.
 * Mantiene el estado observable aunque la actividad esté en segundo plano o se
 * recree, y ofrece acciones Pausar/Reanudar/Detener en la notificación.
 */
class TrackRecordingService : Service() {
    private val handler = Handler(Looper.getMainLooper())
    private var locationCancel: (() -> Unit)? = null
    private var wakeLock: PowerManager.WakeLock? = null
    private var tickerRunning = false
    private var notificationTick = 0
    private val ticker = object : Runnable {
        override fun run() {
            if (!tickerRunning) return
            TrackRecordingService.publishSnapshot()
            notificationTick++
            if (notificationTick >= 5) {
                notificationTick = 0
                notifyUpdate()
            }
            handler.postDelayed(this, 1_000L)
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        instance = this
        NavigationForegroundService.ensureChannel(this)
        restoreFromDisk(applicationContext)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_START -> {
                ensureForeground()
                onStatusChanged()
            }
            ACTION_RESUME -> {
                markResumed(applicationContext)
                ensureForeground()
                onStatusChanged()
            }
            ACTION_PAUSE -> {
                pause(applicationContext)
            }
            ACTION_STOP -> {
                stop(applicationContext)
            }
            ACTION_CANCEL -> {
                cancel(applicationContext)
            }
            else -> {
                restoreFromDisk(applicationContext)
                if (recorder.status != TrackRecorderStatus.IDLE) {
                    ensureForeground()
                    onStatusChanged()
                }
            }
        }
        if (recorder.status == TrackRecorderStatus.IDLE) {
            if (instance === this) endService()
            return START_NOT_STICKY
        }
        return START_STICKY
    }

    internal fun onStatusChanged() {
        when (recorder.status) {
            TrackRecorderStatus.RECORDING -> {
                ensureForeground()
                startTracking()
                notifyUpdate()
            }
            TrackRecorderStatus.PAUSED -> {
                ensureForeground()
                stopTracking()
                releaseWakeLock()
                notifyUpdate()
            }
            TrackRecorderStatus.IDLE -> endService()
        }
    }

    internal fun onPointAdded() {
        notifyUpdate()
    }

    private fun ensureForeground() {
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

    private fun startTracking() {
        stopTracking()
        if (recorder.status != TrackRecorderStatus.RECORDING) return
        acquireWakeLock()
        locationCancel = LocationHelper.startUpdates(applicationContext, includeLastKnown = false) { location ->
            onLocation(applicationContext, location)
            instance?.onPointAdded()
        }
        tickerRunning = true
        notificationTick = 0
        handler.removeCallbacks(ticker)
        handler.post(ticker)
    }

    private fun stopTracking() {
        tickerRunning = false
        handler.removeCallbacks(ticker)
        locationCancel?.invoke()
        locationCancel = null
    }

    private fun notifyUpdate() {
        try {
            val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            manager.notify(NOTIFICATION_ID, buildNotification())
        } catch (_: Exception) {
        }
    }

    private fun buildNotification(): Notification {
        val recording = recorder.status == TrackRecorderStatus.RECORDING
        val name = sessionName.ifBlank { Strings.tr("Recorrido") }
        val title = if (recording) Strings.tr("Grabando recorrido") else Strings.tr("Grabación en pausa")
        val text = Strings.trf(
            "{0} · {1} m · {2} s",
            name,
            String.format(Locale.US, "%.0f", recorder.distance),
            recorder.elapsedSeconds(),
        )
        val openIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val contentIntent = PendingIntent.getActivity(
            this,
            REQUEST_CONTENT,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val builder = NotificationCompat.Builder(this, NavigationForegroundService.CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(text))
            .setContentIntent(contentIntent)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_NAVIGATION)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setColor(0xFFF2C200.toInt())
        if (recording) {
            builder.addAction(
                0,
                Strings.tr("Pausar"),
                actionIntent(ACTION_PAUSE, REQUEST_PAUSE),
            )
        } else {
            builder.addAction(
                0,
                Strings.tr("Reanudar"),
                actionIntent(ACTION_RESUME, REQUEST_PAUSE),
            )
        }
        builder.addAction(
            0,
            Strings.tr("Detener"),
            actionIntent(ACTION_STOP, REQUEST_STOP),
        )
        return builder.build()
    }

    private fun actionIntent(action: String, requestCode: Int): PendingIntent {
        val intent = Intent(this, TrackRecordingService::class.java).apply {
            this.action = action
        }
        return PendingIntent.getService(
            this,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }

    @SuppressLint("WakelockTimeout")
    private fun acquireWakeLock() {
        if (wakeLock?.isHeld == true) return
        try {
            val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "nortia:track-recording").apply {
                setReferenceCounted(false)
                acquire()
            }
        } catch (_: Exception) {
        }
    }

    private fun releaseWakeLock() {
        try {
            if (wakeLock?.isHeld == true) wakeLock?.release()
        } catch (_: Exception) {
        }
        wakeLock = null
    }

    internal fun endService() {
        stopTracking()
        releaseWakeLock()
        try {
            ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        } catch (_: Exception) {
        }
        if (instance === this) instance = null
        stopSelf()
    }

    override fun onDestroy() {
        stopTracking()
        releaseWakeLock()
        if (instance === this) instance = null
        super.onDestroy()
    }

    companion object {
        const val ACTION_START = "com.nortia.app.action.TRACK_START"
        const val ACTION_PAUSE = "com.nortia.app.action.TRACK_PAUSE"
        const val ACTION_RESUME = "com.nortia.app.action.TRACK_RESUME"
        const val ACTION_STOP = "com.nortia.app.action.TRACK_STOP"
        const val ACTION_CANCEL = "com.nortia.app.action.TRACK_CANCEL"
        private const val NOTIFICATION_ID = 4103
        private const val SAVE_INTERVAL_MS = 10_000L
        private var lastSavedAtMs = 0L
        private const val REQUEST_CONTENT = 4201
        private const val REQUEST_PAUSE = 4202
        private const val REQUEST_STOP = 4203

        private val recorder = TrackRecorder()
        private var startedAtMs: Long = 0L
        private var sessionName: String = ""
        private var sessionMode: String = "walk"
        private var recovered: Boolean = false
        private var instance: TrackRecordingService? = null

        private val _state = MutableStateFlow(TrackRecordingSnapshot())
        val state: StateFlow<TrackRecordingSnapshot> = _state.asStateFlow()

        private val _finished = MutableSharedFlow<FinishedRecording>(extraBufferCapacity = 4)
        val finished: SharedFlow<FinishedRecording> = _finished.asSharedFlow()

        private fun appContext(context: Context): Context = context.applicationContext ?: context

        private fun publishSnapshot() {
            _state.value = TrackRecordingSnapshot(
                status = recorder.status,
                points = recorder.pointCount,
                distanceM = recorder.distance,
                elapsedS = recorder.elapsedSeconds(),
                ascentM = recorder.ascent,
                elevation = recorder.currentElevation,
                gpsMode = recorder.gpsMode,
                waypoints = recorder.currentWaypoints,
                name = sessionName,
                mode = sessionMode,
                recovered = recovered,
            )
        }

        private fun saveActive(context: Context) {
            if (recorder.status == TrackRecorderStatus.IDLE) return
            TrackStore.saveActive(appContext(context), recorder, startedAtMs, sessionName, sessionMode)
        }

        fun restoreFromDisk(context: Context) {
            if (recorder.status != TrackRecorderStatus.IDLE) return
            val active = TrackStore.loadActive(appContext(context)) ?: return
            try {
                val restoredStartedAt = active.optLong("startedAtMs", System.currentTimeMillis())
                val accumulatedMs = active.optLong("accumulatedMs", 0L)
                val points = ArrayList<GeoPoint>()
                val arr = active.optJSONArray("points")
                if (arr != null) {
                    for (i in 0 until arr.length()) {
                        val pair = arr.optJSONArray(i) ?: continue
                        points.add(GeoPoint(pair.optDouble(1), pair.optDouble(0)))
                    }
                }
                val profile = parseElevationProfile(active.optJSONArray("profile"))
                val waypoints = parseWaypoints(active.optJSONArray("waypoints"))
                if (points.size < 2) {
                    TrackStore.clearActive(appContext(context))
                    return
                }
                startedAtMs = restoredStartedAt
                sessionName = active.optString("name").ifBlank { Strings.tr("Recorrido recuperado") }
                sessionMode = active.optString("mode", "walk").takeIf {
                    it in listOf("walk", "bike", "car", "truck", "ebike")
                } ?: "walk"
                recorder.restore(
                    startedAtMs = restoredStartedAt,
                    accumulatedMs = accumulatedMs,
                    points = points,
                    elevationProfile = profile,
                    status = TrackRecorderStatus.PAUSED,
                    waypoints = waypoints,
                )
                recovered = true
                publishSnapshot()
            } catch (_: Exception) {
                TrackStore.clearActive(appContext(context))
            }
        }

        /** Consume y borra el recorrido terminado pendiente de guardar. */
        fun consumeFinished(context: Context): FinishedRecording? {
            val finished = TrackStore.loadFinished(appContext(context)) ?: return null
            TrackStore.clearFinished(appContext(context))
            return finished
        }

        private fun emitIntent(context: Context, action: String) {
            val intent = Intent(appContext(context), TrackRecordingService::class.java).apply {
                this.action = action
            }
            try {
                if (action == ACTION_START || action == ACTION_RESUME) {
                    ContextCompat.startForegroundService(appContext(context), intent)
                } else {
                    appContext(context).startService(intent)
                }
            } catch (_: Exception) {
            }
        }

        fun start(context: Context, name: String, mode: String) {
            if (recorder.status != TrackRecorderStatus.IDLE) return
            val now = System.currentTimeMillis()
            startedAtMs = now
            sessionName = name.trim().ifBlank { Strings.trf("Recorrido {0}", java.time.LocalDate.now()) }.take(80)
            sessionMode = mode.takeIf { it in listOf("walk", "bike", "car", "truck", "ebike") } ?: "walk"
            recovered = false
            recorder.start(now)
            publishSnapshot()
            saveActive(context)
            emitIntent(context, ACTION_START)
        }

        fun setSessionName(context: Context, name: String) {
            sessionName = name.trim().take(80)
            if (recorder.status != TrackRecorderStatus.IDLE) saveActive(context)
            publishSnapshot()
        }

        fun setSessionMode(context: Context, mode: String) {
            if (mode !in listOf("walk", "bike", "car", "truck", "ebike")) return
            sessionMode = mode
            if (recorder.status != TrackRecorderStatus.IDLE) saveActive(context)
            publishSnapshot()
        }

        fun pause(context: Context) {
            if (recorder.status != TrackRecorderStatus.RECORDING) return
            recorder.pause()
            publishSnapshot()
            saveActive(context)
            instance?.onStatusChanged()
        }

        private fun markResumed(context: Context): Boolean {
            if (recorder.status != TrackRecorderStatus.PAUSED) return false
            recorder.resume()
            recovered = false
            publishSnapshot()
            saveActive(context)
            return true
        }

        fun resume(context: Context) {
            if (!markResumed(context)) return
            val active = instance
            if (active != null) active.onStatusChanged() else emitIntent(context, ACTION_RESUME)
        }

        fun cancel(context: Context) {
            recorder.cancel()
            recovered = false
            publishSnapshot()
            TrackStore.clearActive(appContext(context))
            instance?.endService()
        }

        fun stop(context: Context) {
            if (recorder.status == TrackRecorderStatus.IDLE) return
            val recorded = recorder.stop()
            val name = sessionName.ifBlank {
                Strings.trf("Recorrido {0}", java.time.LocalDate.now())
            }.take(80)
            val mode = sessionMode
            recovered = false
            publishSnapshot()
            TrackStore.clearActive(appContext(context))
            if (recorded != null && recorded.points.size >= 2) {
                val payload = FinishedRecording(name = name, mode = mode, recorded = recorded)
                TrackStore.saveFinished(appContext(context), payload)
                _finished.tryEmit(payload)
            }
            instance?.endService()
        }

        fun markWaypoint(context: Context, label: String?): TrackWaypoint? {
            if (recorder.status == TrackRecorderStatus.IDLE) return null
            val waypoint = recorder.markWaypoint(label) ?: return null
            publishSnapshot()
            saveActive(context)
            instance?.onPointAdded()
            return waypoint
        }

        fun removeWaypoint(context: Context, index: Int): Boolean {
            if (recorder.status == TrackRecorderStatus.IDLE) return false
            if (!recorder.removeWaypoint(index)) return false
            publishSnapshot()
            saveActive(context)
            instance?.onPointAdded()
            return true
        }

        fun onLocation(context: Context, location: Location) {
            if (!recorder.onLocation(location)) return
            publishSnapshot()
            // Pausar, marcar o detener guardan al momento; entre lecturas basta cada 10 s.
            val now = SystemClock.elapsedRealtime()
            if (recorder.pointCount > 2 && now - lastSavedAtMs < SAVE_INTERVAL_MS) return
            lastSavedAtMs = now
            saveActive(context)
        }
    }
}
