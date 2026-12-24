package com.nortia.app

import androidx.lifecycle.viewModelScope
import com.nortia.app.data.ApiClient
import com.nortia.app.data.ApiException
import com.nortia.app.data.parseSupportLink
import com.nortia.app.data.supportMessageLimit
import com.nortia.app.i18n.Strings
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

// ── Soporte por mensajes ────────────────────────────────────────────────

/** Abre la conversación de un aviso. Devuelve false si el enlace no es de soporte. */
fun NortiaViewModel.openSupportLink(link: String?): Boolean {
    val target = parseSupportLink(link) ?: return false
    if (session.value == null) {
        go(AppScreen.Login)
        return true
    }
    // Un aviso no debe sacar a nadie de la navegación en curso.
    if (screen.value == AppScreen.Navigation) {
        say("Termina la navegación para abrir la conversación.")
        return true
    }
    go(AppScreen.Support(team = target.team, ticketId = target.ticketId))
    return true
}

suspend fun NortiaViewModel.loadSupportInbox(team: Boolean) {
    val current = session.value ?: return
    try {
        val rows = ApiClient.fetchSupportInbox(current.accessToken, team)
        if ((screen.value as? AppScreen.Support)?.team == team) {
            supportInbox.value = rows
            supportError.value = null
        }
    } catch (e: CancellationException) {
        throw e
    } catch (_: Exception) {
        supportError.value = Strings.tr("No pudimos cargar las conversaciones.")
    }
}

suspend fun NortiaViewModel.loadSupportMessages(ticketId: String) {
    val current = session.value ?: return
    try {
        val rows = ApiClient.fetchSupportMessages(current.accessToken, ticketId)
        // La respuesta puede llegar cuando ya se abrió otra conversación.
        if ((screen.value as? AppScreen.Support)?.ticketId != ticketId) return
        val changed = supportMessages.value?.lastOrNull()?.id != rows.lastOrNull()?.id
        supportMessages.value = rows
        supportError.value = null
        if (changed) {
            ApiClient.markSupportRead(current.accessToken, ticketId)
            refreshNotifications()
        }
    } catch (e: CancellationException) {
        throw e
    } catch (_: Exception) {
        supportError.value = Strings.tr("No pudimos cargar los mensajes.")
    }
}

fun NortiaViewModel.sendSupportMessage(ticketId: String, team: Boolean, text: String, onSent: () -> Unit) {
    val body = text.trim()
    if (body.isEmpty() || body.length > supportMessageLimit(team)) return
    supportAction {
        ApiClient.sendSupportMessage(it, ticketId, body)
        onSent()
        loadSupportMessages(ticketId)
    }
}

fun NortiaViewModel.startSupportConversation(subject: String, text: String) {
    supportAction {
        val id = ApiClient.createSupportConversation(it, subject.trim(), text.trim())
        go(AppScreen.Support(ticketId = id))
    }
}

/** Si falla, el texto se queda en pantalla para reintentar. */
private fun NortiaViewModel.supportAction(action: suspend (token: String) -> Unit) {
    val current = session.value ?: return
    if (supportBusy.value) return
    supportBusy.value = true
    viewModelScope.launch {
        try {
            action(current.accessToken)
        } catch (e: ApiException) {
            say(e.message ?: "No pudimos enviar el mensaje.")
        } catch (_: Exception) {
            say("No pudimos enviar el mensaje.")
        } finally {
            supportBusy.value = false
        }
    }
}

suspend fun NortiaViewModel.supportAttachmentUrl(path: String): String? {
    val current = session.value ?: return null
    return ApiClient.signedSupportUrl(current.accessToken, path)
}
