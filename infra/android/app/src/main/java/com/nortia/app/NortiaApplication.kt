package com.nortia.app

import android.app.Application
import com.nortia.app.data.CrashReporter
import com.nortia.app.data.OfflineMapsManager
import com.nortia.app.data.OfflineQueue
import com.nortia.app.data.RoutePacksManager
import com.nortia.app.data.SessionManager
import com.nortia.app.data.SessionStore
import com.nortia.app.i18n.AppLocale
import com.nortia.app.service.NavigationForegroundService
import com.nortia.app.update.UpdateManager
import com.nortia.app.worker.CrashReportWorker
import com.nortia.app.worker.NotificationWorker
import com.nortia.app.worker.SyncWorker
import com.nortia.app.worker.UpdateCheckWorker
import org.maplibre.android.MapLibre
import java.io.File

class NortiaApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        CrashReporter.install(this)
        SessionManager.init(this)
        AppLocale.current = SessionStore(this).language
        try {
            File(filesDir, "maneuver_cache").deleteRecursively()
        } catch (_: Exception) {
        }
        MapLibre.getInstance(this)
        NotificationWorker.ensureChannel(this)
        NavigationForegroundService.ensureChannel(this)
        UpdateManager.init(this)
        UpdateCheckWorker.schedule(this)
        OfflineMapsManager.init(this)
        RoutePacksManager.init(this)
        try {
            if (CrashReporter.pending(this).isNotEmpty()) CrashReportWorker.schedule(this)
        } catch (_: Exception) {
        }
        try {
            if (OfflineQueue.pendingCount(this) > 0) SyncWorker.schedule(this)
        } catch (_: Exception) {
        }
    }
}
