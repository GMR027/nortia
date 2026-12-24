package com.nortia.app.data

import android.content.Context
import kotlinx.coroutines.flow.MutableStateFlow
import org.json.JSONObject

sealed interface RefreshResult {
    data class Renewed(val session: UserSession) : RefreshResult
    /** El servidor rechazó el refresh token: hay que volver a iniciar sesión. */
    data object Rejected : RefreshResult
    /** Sin red o servidor caído: se puede reintentar después. */
    data object Unavailable : RefreshResult
}

/**
 * Único lugar que renueva la sesión. La pantalla y los workers viven en el mismo
 * proceso: si cada uno renovara por su cuenta usarían el mismo refresh token dos
 * veces y el servidor podría cerrar la sesión.
 */
object SessionManager {
    private const val EXPIRY_MARGIN_MS = 60_000L
    private val lock = Any()
    private var store: SessionStore? = null
    private var rejectedRefreshToken: String? = null

    /** Sesión vigente, compartida por todo el proceso. */
    val current = MutableStateFlow<UserSession?>(null)

    /** Verdadero cuando el servidor ya no acepta la sesión guardada. */
    val expired = MutableStateFlow(false)

    fun init(context: Context) {
        store = SessionStore(context.applicationContext).also { it.loadSession() }
    }

    internal fun onSaved(session: UserSession) {
        current.value = session
        expired.value = false
    }

    internal fun onCleared() {
        current.value = null
        expired.value = false
    }

    /**
     * Devuelve el token que debe usar una petición hecha con [token], renovándolo
     * si está por vencer o si [rejected] (el servidor respondió 401).
     * Los tokens que no son de la sesión guardada (p. ej. un acceso con 2FA a
     * medias) se devuelven sin tocar.
     */
    fun tokenFor(
        token: String,
        rejected: Boolean = false,
        now: Long = System.currentTimeMillis(),
        refresh: (UserSession) -> RefreshResult,
    ): String {
        val initial = current.value ?: return token
        if (tokenClaim(token, "sub") != initial.userId) return token
        if (!rejected && !isExpiring(token, now)) return token
        synchronized(lock) {
            val live = current.value ?: return token
            if (live.userId != initial.userId) return token
            // Otro hilo pudo renovarla mientras esperábamos.
            if (live.accessToken != token && !isExpiring(live.accessToken, now)) return live.accessToken
            val refreshToken = live.refreshToken ?: return token
            if (refreshToken == rejectedRefreshToken) return token
            return when (val result = refresh(live)) {
                is RefreshResult.Renewed -> {
                    // Si cerró sesión o entró de nuevo durante la petición, no la pisamos.
                    if (current.value?.refreshToken == refreshToken) {
                        store?.saveSession(result.session) ?: onSaved(result.session)
                        result.session.accessToken
                    } else {
                        token
                    }
                }
                RefreshResult.Rejected -> {
                    rejectedRefreshToken = refreshToken
                    if (current.value?.refreshToken == refreshToken) expired.value = true
                    token
                }
                RefreshResult.Unavailable -> token
            }
        }
    }

    fun isExpiring(token: String, now: Long = System.currentTimeMillis()): Boolean {
        val exp = tokenClaim(token, "exp")?.toLongOrNull() ?: return false
        return exp * 1_000L - now < EXPIRY_MARGIN_MS
    }

    fun tokenClaim(token: String, name: String): String? = try {
        val payload = token.split('.').getOrNull(1)
        if (payload == null) null
        else JSONObject(String(java.util.Base64.getUrlDecoder().decode(payload), Charsets.UTF_8))
            .opt(name)?.toString()
    } catch (_: Exception) {
        null
    }
}
