package com.nortia.app.worker

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.nortia.app.data.ApiClient
import com.nortia.app.data.OfflineQueue
import com.nortia.app.data.SessionStore
import java.util.concurrent.TimeUnit

class SyncWorker(
    appContext: Context,
    params: WorkerParameters,
) : CoroutineWorker(appContext, params) {
    override suspend fun doWork(): Result {
        val store = SessionStore(applicationContext)
        if (OfflineQueue.pendingCount(applicationContext) == 0) return Result.success()
        var session = store.loadSession() ?: return Result.success()
        try {
            val refreshed = ApiClient.refreshSession(session)
            if (refreshed != null) {
                store.saveSession(refreshed)
                session = refreshed
            }
        } catch (_: Exception) {
        }
        return try {
            val result = OfflineQueue.flush(applicationContext, session.accessToken, session.userId)
            if (result.remaining > 0 && result.retryNetwork) Result.retry() else Result.success()
        } catch (_: Exception) {
            Result.retry()
        }
    }

    companion object {
        const val WORK_NAME = "nortia-offline-sync"

        fun schedule(context: Context) {
            val request = OneTimeWorkRequestBuilder<SyncWorker>()
                .setConstraints(
                    Constraints.Builder()
                        .setRequiredNetworkType(NetworkType.CONNECTED)
                        .build(),
                )
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 15, TimeUnit.SECONDS)
                .build()
            WorkManager.getInstance(context).enqueueUniqueWork(
                WORK_NAME,
                ExistingWorkPolicy.KEEP,
                request,
            )
        }
    }
}
