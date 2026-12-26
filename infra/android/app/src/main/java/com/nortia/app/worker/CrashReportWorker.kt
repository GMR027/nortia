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
import com.nortia.app.data.ApiException
import com.nortia.app.data.CrashReporter
import com.nortia.app.data.SessionStore
import org.json.JSONException
import org.json.JSONObject
import java.util.concurrent.TimeUnit

/** Envía los cierres inesperados guardados en la sesión anterior. */
class CrashReportWorker(
    appContext: Context,
    params: WorkerParameters,
) : CoroutineWorker(appContext, params) {
    override suspend fun doWork(): Result {
        if (!SessionStore(applicationContext).errorReportsEnabled) {
            CrashReporter.discardAll(applicationContext)
            return Result.success()
        }
        for (file in CrashReporter.pending(applicationContext)) {
            try {
                ApiClient.reportClientError(JSONObject(file.readText()))
                file.delete()
            } catch (_: JSONException) {
                // El cierre pudo dejar el archivo a medias.
                file.delete()
            } catch (e: ApiException) {
                val rejected = e.status != null && e.status in 400..499 && e.status != 429
                if (rejected) file.delete()
                else return if (runAttemptCount < MAX_ATTEMPTS) Result.retry() else Result.failure()
            }
        }
        return Result.success()
    }

    companion object {
        private const val WORK_NAME = "nortia-crash-reports"
        private const val MAX_ATTEMPTS = 5

        fun schedule(context: Context) {
            val request = OneTimeWorkRequestBuilder<CrashReportWorker>()
                .setConstraints(
                    Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build(),
                )
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
                .build()
            WorkManager.getInstance(context).enqueueUniqueWork(WORK_NAME, ExistingWorkPolicy.KEEP, request)
        }
    }
}
