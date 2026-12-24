package com.nortia.app

import androidx.lifecycle.viewModelScope
import com.nortia.app.data.ApiClient
import com.nortia.app.data.ApiException
import com.nortia.app.data.AppNotification
import com.nortia.app.i18n.Strings
import kotlinx.coroutines.launch
import java.time.Instant

// ── Notificaciones ──────────────────────────────────────────────────────

fun NortiaViewModel.refreshNotifications() {
    val current = session.value ?: return
    notificationsLoading.value = true
    notificationsError.value = null
    viewModelScope.launch {
        try {
            notifications.value = ApiClient.fetchNotifications(current.accessToken, current.userId)
        } catch (e: ApiException) {
            notificationsError.value = e.message ?: Strings.tr("No pudimos cargar los avisos.")
        } catch (_: Exception) {
            notificationsError.value = Strings.tr("No pudimos cargar los avisos.")
        } finally {
            notificationsLoading.value = false
        }
    }
}

fun NortiaViewModel.markNotificationRead(item: AppNotification) {
    if (item.readAt != null) return
    val current = session.value ?: return
    val now = Instant.now().toString()
    notifications.value = notifications.value.map {
        if (it.id == item.id) it.copy(readAt = now) else it
    }
    viewModelScope.launch {
        try {
            ApiClient.markNotificationRead(current.accessToken, item.id)
        } catch (_: Exception) {
        }
    }
}

fun NortiaViewModel.markAllNotificationsRead() {
    val current = session.value ?: return
    val now = Instant.now().toString()
    notifications.value = notifications.value.map { if (it.readAt == null) it.copy(readAt = now) else it }
    viewModelScope.launch {
        try {
            ApiClient.markAllNotificationsRead(current.accessToken, current.userId)
        } catch (_: Exception) {
        }
    }
}
