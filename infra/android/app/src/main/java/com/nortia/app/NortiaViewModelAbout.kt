package com.nortia.app

import androidx.lifecycle.viewModelScope
import com.nortia.app.data.ApiClient
import com.nortia.app.data.ApiException
import com.nortia.app.data.AppConfig
import com.nortia.app.data.AppUpdateInfo
import com.nortia.app.data.AppVersionInfo
import com.nortia.app.data.ExportResult
import com.nortia.app.data.OfflineMapsManager
import com.nortia.app.data.OfflineQueue
import com.nortia.app.data.StorageQuotas
import com.nortia.app.data.StorageUsage
import com.nortia.app.data.UpdateDownloadState
import com.nortia.app.data.UpdateRules
import com.nortia.app.i18n.Strings
import com.nortia.app.service.UpdateDownloadService
import com.nortia.app.update.UpdateManager
import kotlinx.coroutines.launch
import java.time.Instant

// ── Legal, versiones, almacenamiento y cuenta ──────────────────────────

fun NortiaViewModel.loadLegal() {
    legalLoading.value = true
    legalError.value = null
    viewModelScope.launch {
        try {
            val docs = ApiClient.fetchActiveLegalDocuments()
            legalDocuments.value = docs
            val current = session.value
            if (current != null) {
                val accepted = ApiClient.fetchLegalAcceptances(current.accessToken, current.userId)
                    .map { it.documentId }.toSet()
                legalMissing.value = docs.filter { it.requiresReacceptance && it.id !in accepted }
            } else {
                legalMissing.value = emptyList()
            }
        } catch (e: Exception) {
            if (legalDocuments.value.isEmpty()) {
                legalError.value = (e as? ApiException)?.message ?: Strings.tr("No pudimos cargar los documentos legales.")
            }
        } finally {
            legalLoading.value = false
        }
    }
}

fun NortiaViewModel.acceptLegalDocuments(ids: List<String>) {
    val current = session.value ?: return
    if (ids.isEmpty()) return
    legalBusy.value = true
    legalError.value = null
    viewModelScope.launch {
        try {
            ApiClient.acceptLegalDocuments(current.accessToken, ids)
            store.legalAcceptanceSignature = "${Instant.now()}:${ids.sorted().joinToString(",")}"
            say("Documentos legales aceptados.")
            loadLegal()
        } catch (e: Exception) {
            legalError.value = (e as? ApiException)?.message ?: Strings.tr("No pudimos registrar la aceptación.")
        } finally {
            legalBusy.value = false
        }
    }
}

internal fun NortiaViewModel.compareVersions(a: String?, b: String?): Int {
    if (a.isNullOrBlank() || b.isNullOrBlank()) return 0
    val pa = a.trim().removePrefix("v").split(".", "-").mapNotNull { it.toIntOrNull() }
    val pb = b.trim().removePrefix("v").split(".", "-").mapNotNull { it.toIntOrNull() }
    val size = maxOf(pa.size, pb.size)
    for (i in 0 until size) {
        val x = pa.getOrElse(i) { 0 }
        val y = pb.getOrElse(i) { 0 }
        if (x != y) return x.compareTo(y)
    }
    return 0
}

fun NortiaViewModel.checkVersionsAndAnnouncements(requested: Boolean = false) {
    if (requested) {
        updateChecking.value = true
        updateCheckError.value = null
    }
    updateCheckJob?.cancel()
    updateCheckJob = viewModelScope.launch {
        try {
            val versions = ApiClient.fetchAppVersions()
            val settings = ApiClient.fetchVersionSettings()
            appVersions.value = versions
            versionSettings.value = settings
            val currentVersion = AppConfig.APP_VERSION_NAME
            val currentCode = BuildConfig.VERSION_CODE
            val update = UpdateRules.selectUpdate(currentCode, versions, settings)
            availableUpdate.value = update
            updateRequired.value = update?.required == true
            updateCheckError.value = null
            val latest = versions.firstOrNull()
            if (latest != null) {
                val seen = store.lastSeenVersion
                val seenThis = seen == latest.id || seen == latest.version
                val newerThanInstalled = compareVersions(latest.version, currentVersion) > 0 ||
                    (latest.androidVersionCode != null && latest.androidVersionCode > currentCode)
                latestVersionNotice.value = if (!seenThis && newerThanInstalled) latest else null
            } else {
                latestVersionNotice.value = null
            }
            if (update != null) {
                val dismissed = store.dismissedUpdateVersionCode == update.versionCode
                if (update.required || requested) {
                    showUpdateDialog.value = true
                } else if (!dismissed &&
                    store.lastSeenVersion != update.versionInfo.id &&
                    store.lastSeenVersion != update.versionInfo.version
                ) {
                    showUpdateDialog.value = true
                }
            } else if (requested) {
                showUpdateDialog.value = false
                say("No hay actualizaciones disponibles.")
            }
        } catch (_: Exception) {
            if (requested) {
                updateCheckError.value = Strings.tr("No pudimos comprobar actualizaciones. Revisa tu conexión e inténtalo de nuevo.")
                showUpdateDialog.value = true
            } else if (showUpdateDialog.value && availableUpdate.value == null) {
                updateCheckError.value = Strings.tr("No pudimos comprobar actualizaciones. Revisa tu conexión e inténtalo de nuevo.")
            }
        } finally {
            if (requested) updateChecking.value = false
        }
    }
}

fun NortiaViewModel.openUpdateDialog() {
    val ready = UpdateManager.state.value as? UpdateDownloadState.Ready
    if (availableUpdate.value == null && ready != null) {
        availableUpdate.value = ready.info
        updateRequired.value = ready.info.required
    }
    showUpdateDialog.value = true
    checkVersionsAndAnnouncements(requested = true)
}

fun NortiaViewModel.retryUpdateCheck() {
    checkVersionsAndAnnouncements(requested = true)
}

fun NortiaViewModel.dismissUpdateDialog() {
    if (updateRequired.value) return
    availableUpdate.value?.let { store.dismissedUpdateVersionCode = it.versionCode }
    showUpdateDialog.value = false
    updateCheckError.value = null
}

fun NortiaViewModel.startUpdateDownload(info: AppUpdateInfo) {
    showUpdateDialog.value = true
    updateCheckError.value = null
    val currentState = UpdateManager.state.value
    if (currentState is UpdateDownloadState.Ready && currentState.info.versionCode == info.versionCode) return
    if (!UpdateDownloadService.start(app, info)) {
        updateCheckError.value = Strings.tr("No pudimos iniciar la descarga de la actualización.")
    }
}

fun NortiaViewModel.markVersionSeen(version: AppVersionInfo) {
    store.lastSeenVersion = version.id
    latestVersionNotice.value = null
    val current = session.value ?: return
    viewModelScope.launch {
        runCatching { ApiClient.markVersionSeen(current.accessToken, current.userId, version.id) }
    }
}

fun NortiaViewModel.markLatestVersionSeen() {
    val latest = appVersions.value.firstOrNull() ?: return
    markVersionSeen(latest)
}

fun NortiaViewModel.loadStorageInfo() {
    storageLoading.value = true
    storageError.value = null
    val current = session.value
    viewModelScope.launch {
        try {
            val quotas = try {
                ApiClient.fetchStorageQuotas()
            } catch (_: Exception) {
                StorageQuotas(500L * 1024 * 1024, 2048L * 1024 * 1024)
            }
            storageQuotas.value = quotas
            storageUsage.value = if (current != null) {
                ApiClient.fetchStorageUsage(current.accessToken, current.userId)
            } else {
                StorageUsage(0L, 0, 0L, 0)
            }
        } catch (e: Exception) {
            storageError.value = (e as? ApiException)?.message ?: Strings.tr("No pudimos cargar el almacenamiento.")
        } finally {
            storageLoading.value = false
        }
    }
}

fun NortiaViewModel.clearPendingQueue() {
    viewModelScope.launch {
        OfflineQueue.clear(app)
        syncPendingCount()
        say("Cola de sincronización vaciada.")
    }
}

fun NortiaViewModel.clearAmbientMapCache() {
    OfflineMapsManager.clearAmbientCache(app) { error ->
        say(if (error == null) Strings.tr("Caché temporal del mapa limpiada.") else error)
    }
}

fun NortiaViewModel.syncPendingNow() {
    val current = session.value ?: run {
        say("Inicia sesión para sincronizar.")
        return
    }
    viewModelScope.launch {
        securityLoading.value = false
        val result = try {
            OfflineQueue.flush(app, current.accessToken, current.userId)
        } catch (e: Exception) {
            say(Strings.trf("No pudimos sincronizar: {0}", e.message ?: Strings.tr("sin conexión")))
            syncPendingCount()
            return@launch
        }
        syncPendingCount()
        if (result.remaining == 0) {
            say("Todo sincronizado.")
        } else {
            say(
                Strings.trf(
                    "Quedan {0} elementos pendientes. {1}",
                    result.remaining,
                    result.lastError.orEmpty(),
                ).trim(),
            )
        }
        loadSavedPlaces()
        loadTracks()
    }
}

fun NortiaViewModel.loadAccountAndSecurity() {
    loadSecurity()
}

fun NortiaViewModel.exportAccountData() {
    val current = session.value ?: return
    accountBusy.value = true
    accountError.value = null
    accountExportUrl.value = null
    viewModelScope.launch {
        try {
            val result: ExportResult = ApiClient.exportAccountData(current.accessToken)
            accountExportUrl.value = result.url
        } catch (e: Exception) {
            accountError.value = (e as? ApiException)?.message ?: Strings.tr("No pudimos preparar la exportación.")
        } finally {
            accountBusy.value = false
        }
    }
}

fun NortiaViewModel.deleteAccount() {
    val current = session.value ?: return
    accountBusy.value = true
    accountError.value = null
    viewModelScope.launch {
        try {
            ApiClient.deleteAccount(current.accessToken)
            accountBusy.value = false
            signOut()
            screen.value = AppScreen.Login
            say("Tu cuenta y tus datos fueron eliminados.")
        } catch (e: Exception) {
            accountError.value = (e as? ApiException)?.message ?: Strings.tr("No pudimos eliminar la cuenta.")
            accountBusy.value = false
        }
    }
}

fun NortiaViewModel.clearAccountFeedback() {
    accountError.value = null
    accountExportUrl.value = null
}

fun NortiaViewModel.clearSecurityFeedback() {
    securityError.value = null
    securityNotice.value = null
}
