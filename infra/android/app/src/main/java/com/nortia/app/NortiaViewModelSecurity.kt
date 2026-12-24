package com.nortia.app

import androidx.lifecycle.viewModelScope
import com.nortia.app.data.ApiClient
import com.nortia.app.data.ApiException
import com.nortia.app.i18n.Strings
import kotlinx.coroutines.launch
import org.json.JSONObject

// ── Seguridad y MFA ─────────────────────────────────────────────────────

fun NortiaViewModel.verifyMfaCode(code: String) {
    val pending = pendingMfaSession.value ?: return
    val clean = code.trim()
    if (clean.length != 6 || clean.any { !it.isDigit() }) {
        authError.value = Strings.tr("Escribe el código de 6 dígitos de tu app de autenticación.")
        return
    }
    val factor = mfaFactors.value.firstOrNull { it.factorType == "totp" && it.status == "verified" }
    if (factor == null) {
        authError.value = Strings.tr("Usa un código de respaldo para continuar.")
        return
    }
    authLoading.value = true
    authError.value = null
    viewModelScope.launch {
        try {
            val verified = ApiClient.mfaChallengeAndVerify(pending.accessToken, factor.id, clean, pending)
            val p = try {
                ApiClient.fetchProfile(verified.accessToken, verified.userId)
            } catch (_: Exception) {
                null
            }
            afterLogin(verified, p)
            screen.value = if (p != null && p.onboardedAt == null) AppScreen.Onboarding else AppScreen.Map
        } catch (e: ApiException) {
            authError.value = e.message ?: Strings.tr("No pudimos verificar el código.")
        } catch (_: Exception) {
            authError.value = Strings.tr("No pudimos verificar el código.")
        } finally {
            authLoading.value = false
        }
    }
}

fun NortiaViewModel.verifyMfaRecoveryCode(code: String) {
    val pending = pendingMfaSession.value ?: return
    val clean = code.trim()
    if (clean.isEmpty()) {
        authError.value = Strings.tr("Escribe uno de tus códigos de respaldo.")
        return
    }
    authLoading.value = true
    authError.value = null
    viewModelScope.launch {
        try {
            val verified = ApiClient.mfaRecoveryVerify(pending.accessToken, clean, pending)
            val p = try {
                ApiClient.fetchProfile(verified.accessToken, verified.userId)
            } catch (_: Exception) {
                null
            }
            afterLogin(verified, p)
            screen.value = if (p != null && p.onboardedAt == null) AppScreen.Onboarding else AppScreen.Map
        } catch (e: ApiException) {
            authError.value = e.message ?: Strings.tr("No pudimos verificar el código de respaldo.")
        } catch (_: Exception) {
            authError.value = Strings.tr("No pudimos verificar el código de respaldo.")
        } finally {
            authLoading.value = false
        }
    }
}

fun NortiaViewModel.cancelMfa() {
    pendingMfaSession.value = null
    mfaFactors.value = emptyList()
    authError.value = null
    authLoading.value = false
    screen.value = AppScreen.Login
}

fun NortiaViewModel.loadSecurity(silent: Boolean = false) {
    val current = session.value ?: return
    if (!silent) securityLoading.value = true
    if (!silent) securityError.value = null
    viewModelScope.launch {
        try {
            val acc = ApiClient.fetchAccount(current.accessToken)
            account.value = acc
            mfaFactors.value = acc.factors
            val verified = acc.factors.filter { it.status == "verified" }
            val hasTotp = verified.any { it.factorType == "totp" }
            val serverMethod = try {
                ApiClient.fetchUserSettings(current.accessToken, current.userId).twoFactorMethod
            } catch (_: Exception) {
                null
            }
            store.twoFactorMethod = when {
                hasTotp -> "totp"
                serverMethod != null && serverMethod != "totp" -> serverMethod
                else -> "none"
            }
            recoveryStatus.value = try {
                ApiClient.mfaRecoveryStatus(current.accessToken)
            } catch (_: Exception) {
                null
            }
            sessions.value = try {
                ApiClient.listMySessions(current.accessToken)
            } catch (_: Exception) {
                emptyList()
            }
        } catch (e: Exception) {
            if (!silent) securityError.value = (e as? ApiException)?.message ?: Strings.tr("No pudimos cargar la seguridad de la cuenta.")
        } finally {
            securityLoading.value = false
        }
    }
}

fun NortiaViewModel.startTotpEnrollment() {
    val current = session.value ?: return
    securityLoading.value = true
    securityError.value = null
    securityNotice.value = null
    viewModelScope.launch {
        try {
            mfaEnrollment.value = ApiClient.mfaEnrollTotp(current.accessToken, "Nortia Android")
        } catch (e: ApiException) {
            securityError.value = e.message ?: Strings.tr("No pudimos iniciar la verificación en dos pasos.")
        } catch (_: Exception) {
            securityError.value = Strings.tr("No pudimos iniciar la verificación en dos pasos.")
        } finally {
            securityLoading.value = false
        }
    }
}

fun NortiaViewModel.confirmTotpEnrollment(code: String) {
    val current = session.value ?: return
    val enrollment = mfaEnrollment.value ?: return
    val clean = code.trim()
    if (clean.length != 6 || clean.any { !it.isDigit() }) {
        securityError.value = Strings.tr("Escribe el código de 6 dígitos.")
        return
    }
    securityLoading.value = true
    securityError.value = null
    securityNotice.value = null
    viewModelScope.launch {
        try {
            val upgraded = ApiClient.mfaChallengeAndVerify(current.accessToken, enrollment.factorId, clean, current)
            store.saveSession(upgraded)
            session.value = upgraded
            ApiClient.updateUserSettings(
                upgraded.accessToken,
                upgraded.userId,
                JSONObject().put("two_factor_method", "totp"),
            )
            store.twoFactorMethod = "totp"
            mfaEnrollment.value = null
            securityNotice.value = Strings.tr("Verificación en dos pasos activada.")
            loadSecurity(silent = true)
        } catch (e: ApiException) {
            securityError.value = e.message ?: Strings.tr("Código incorrecto.")
        } catch (_: Exception) {
            securityError.value = Strings.tr("No pudimos activar la verificación en dos pasos.")
        } finally {
            securityLoading.value = false
        }
    }
}

fun NortiaViewModel.cancelTotpEnrollment() {
    val current = session.value ?: return
    val enrollment = mfaEnrollment.value ?: return
    mfaEnrollment.value = null
    securityError.value = null
    viewModelScope.launch {
        runCatching { ApiClient.mfaUnenroll(current.accessToken, enrollment.factorId) }
        loadSecurity(silent = true)
    }
}

fun NortiaViewModel.disableTotp(code: String) {
    val current = session.value ?: return
    val clean = code.trim()
    if (clean.length != 6 || clean.any { !it.isDigit() }) {
        securityError.value = Strings.tr("Escribe tu código actual de 6 dígitos para desactivar.")
        return
    }
    val factor = mfaFactors.value.firstOrNull { it.factorType == "totp" && it.status == "verified" }
    if (factor == null) {
        securityError.value = Strings.tr("No hay una app de autenticación activa.")
        return
    }
    securityLoading.value = true
    securityError.value = null
    securityNotice.value = null
    viewModelScope.launch {
        try {
            val reauth = ApiClient.mfaChallengeAndVerify(current.accessToken, factor.id, clean, current)
            store.saveSession(reauth)
            session.value = reauth
            val hasRecovery = account.value?.factors?.any {
                it.factorType == "recovery_code" && it.status == "verified"
            } == true
            if (hasRecovery) {
                runCatching { ApiClient.mfaRecoveryUnenroll(reauth.accessToken) }
            }
            ApiClient.mfaUnenroll(reauth.accessToken, factor.id)
            ApiClient.updateUserSettings(
                reauth.accessToken,
                reauth.userId,
                JSONObject().put("two_factor_method", "none"),
            )
            store.twoFactorMethod = "none"
            securityNotice.value = Strings.tr("Verificación en dos pasos desactivada.")
            loadSecurity(silent = true)
        } catch (e: ApiException) {
            securityError.value = e.message ?: Strings.tr("No pudimos desactivar la verificación.")
        } catch (_: Exception) {
            securityError.value = Strings.tr("No pudimos desactivar la verificación.")
        } finally {
            securityLoading.value = false
        }
    }
}

fun NortiaViewModel.generateRecoveryCodes() {
    val current = session.value ?: return
    securityLoading.value = true
    securityError.value = null
    securityNotice.value = null
    viewModelScope.launch {
        try {
            val codes = ApiClient.mfaRecoveryGenerate(current.accessToken)
            recoveryCodes.value = codes
            securityNotice.value = Strings.tr("Códigos de respaldo creados. Guárdalos en un lugar seguro; no se volverán a mostrar.")
            recoveryStatus.value = try { ApiClient.mfaRecoveryStatus(current.accessToken) } catch (_: Exception) { codes.size to codes.size }
        } catch (e: ApiException) {
            securityError.value = e.message ?: Strings.tr("No pudimos generar los códigos de respaldo.")
        } catch (_: Exception) {
            securityError.value = Strings.tr("No pudimos generar los códigos de respaldo.")
        } finally {
            securityLoading.value = false
        }
    }
}

fun NortiaViewModel.regenerateRecoveryCodes() {
    val current = session.value ?: return
    securityLoading.value = true
    securityError.value = null
    securityNotice.value = null
    viewModelScope.launch {
        try {
            val codes = ApiClient.mfaRecoveryRegenerate(current.accessToken)
            recoveryCodes.value = codes
            securityNotice.value = Strings.tr("Códigos de respaldo regenerados. Los anteriores ya no funcionan.")
            recoveryStatus.value = try { ApiClient.mfaRecoveryStatus(current.accessToken) } catch (_: Exception) { codes.size to codes.size }
        } catch (e: ApiException) {
            securityError.value = e.message ?: Strings.tr("No pudimos regenerar los códigos.")
        } catch (_: Exception) {
            securityError.value = Strings.tr("No pudimos regenerar los códigos.")
        } finally {
            securityLoading.value = false
        }
    }
}

fun NortiaViewModel.unenrollRecoveryCodes() {
    val current = session.value ?: return
    securityLoading.value = true
    securityError.value = null
    securityNotice.value = null
    viewModelScope.launch {
        try {
            ApiClient.mfaRecoveryUnenroll(current.accessToken)
            recoveryCodes.value = emptyList()
            securityNotice.value = Strings.tr("Códigos de respaldo eliminados.")
            loadSecurity(silent = true)
        } catch (e: ApiException) {
            securityError.value = e.message ?: Strings.tr("No pudimos eliminar los códigos.")
        } catch (_: Exception) {
            securityError.value = Strings.tr("No pudimos eliminar los códigos.")
        } finally {
            securityLoading.value = false
        }
    }
}

fun NortiaViewModel.hideRecoveryCodes() {
    recoveryCodes.value = emptyList()
}
