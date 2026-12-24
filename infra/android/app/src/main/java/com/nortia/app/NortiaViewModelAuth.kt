package com.nortia.app

import androidx.lifecycle.viewModelScope
import com.nortia.app.data.ApiClient
import com.nortia.app.data.ApiException
import com.nortia.app.data.OfflineQueue
import com.nortia.app.data.PlaceMarkerImageCache
import com.nortia.app.data.TrackRecorderStatus
import com.nortia.app.data.TrackStore
import com.nortia.app.i18n.Strings
import com.nortia.app.service.NavigationForegroundService
import com.nortia.app.worker.NotificationWorker
import kotlinx.coroutines.launch
import java.io.File
import java.time.Instant

// ── Autenticación y onboarding ──────────────────────────────────────────

fun NortiaViewModel.go(screen: AppScreen) {
    this.screen.value = screen
    authError.value = null
    authLoading.value = false
}

fun NortiaViewModel.openLegal(returnTo: AppScreen) {
    legalReturnScreen = returnTo
    go(AppScreen.Legal)
}

fun NortiaViewModel.closeLegal() {
    val target = legalReturnScreen
        ?: if (session.value != null) AppScreen.Settings else AppScreen.Map
    legalReturnScreen = null
    go(target)
}

fun NortiaViewModel.signIn(email: String, password: String) {
    val cleanEmail = email.trim()
    if (cleanEmail.isEmpty() || password.isEmpty()) {
        authError.value = Strings.tr("Escribe tu correo y contraseña.")
        return
    }
    authLoading.value = true
    authError.value = null
    viewModelScope.launch {
        try {
            val result = ApiClient.signIn(cleanEmail, password)
            val acc = try {
                ApiClient.fetchAccount(result.accessToken)
            } catch (_: Exception) {
                null
            }
            account.value = acc
            val assurance = ApiClient.assuranceFor(result.accessToken, acc)
            val verifiedFactors = acc?.factors?.filter { it.status == "verified" }.orEmpty()
            if (verifiedFactors.isNotEmpty() && assurance.currentLevel != "aal2") {
                pendingMfaSession.value = result
                mfaFactors.value = verifiedFactors
                screen.value = AppScreen.Mfa
                return@launch
            }
            val p = try {
                ApiClient.fetchProfile(result.accessToken, result.userId)
            } catch (_: Exception) {
                null
            }
            afterLogin(result, p)
            screen.value = if (p != null && p.onboardedAt == null) AppScreen.Onboarding else AppScreen.Map
        } catch (e: ApiException) {
            authError.value = e.message ?: Strings.tr("No pudimos iniciar sesión.")
        } catch (_: Exception) {
            authError.value = Strings.tr("No pudimos iniciar sesión.")
        } finally {
            authLoading.value = false
        }
    }
}

fun NortiaViewModel.signUp(email: String, password: String, acceptedLegal: Boolean) {
    val cleanEmail = email.trim()
    if (cleanEmail.isEmpty()) {
        authError.value = Strings.tr("Escribe tu correo.")
        return
    }
    if (password.length < 10 || !password.any { it.isUpperCase() } || !password.any { it.isDigit() }) {
        authError.value = Strings.tr("La contraseña debe tener al menos 10 caracteres, una mayúscula y un número.")
        return
    }
    if (!acceptedLegal) {
        authError.value = Strings.tr("Debes aceptar los términos y la privacidad para crear la cuenta.")
        return
    }
    authLoading.value = true
    authError.value = null
    viewModelScope.launch {
        try {
            val result = ApiClient.signUp(cleanEmail, password, acceptedLegal)
            if (result.session != null) {
                val p = try {
                    ApiClient.fetchProfile(result.session.accessToken, result.session.userId)
                } catch (_: Exception) {
                    null
                }
                afterLogin(result.session, p)
                screen.value = AppScreen.Onboarding
            } else {
                pendingEmail.value = cleanEmail
                screen.value = AppScreen.Verify
            }
        } catch (e: ApiException) {
            authError.value = e.message ?: Strings.tr("No pudimos crear la cuenta.")
        } catch (_: Exception) {
            authError.value = Strings.tr("No pudimos crear la cuenta.")
        } finally {
            authLoading.value = false
        }
    }
}

fun NortiaViewModel.resendVerification() {
    val email = pendingEmail.value.ifBlank { profile.value?.username.orEmpty() }
    if (email.isBlank()) return
    authLoading.value = true
    authError.value = null
    viewModelScope.launch {
        try {
            ApiClient.resendVerification(email)
            say("Te reenviamos el correo de verificación.")
        } catch (e: ApiException) {
            authError.value = e.message ?: Strings.tr("No pudimos reenviar el correo.")
        } finally {
            authLoading.value = false
        }
    }
}

fun NortiaViewModel.resetPassword(email: String) {
    val cleanEmail = email.trim()
    if (cleanEmail.isEmpty()) {
        authError.value = Strings.tr("Escribe tu correo.")
        return
    }
    authLoading.value = true
    authError.value = null
    viewModelScope.launch {
        try {
            ApiClient.resetPassword(cleanEmail)
            say("Te enviamos un correo para recuperar tu contraseña.")
        } catch (e: ApiException) {
            authError.value = e.message ?: Strings.tr("No pudimos enviar el correo.")
        } finally {
            authLoading.value = false
        }
    }
}

fun NortiaViewModel.finishOnboarding() {
    val current = session.value
    viewModelScope.launch {
        if (current != null) {
            try {
                ApiClient.markOnboarded(current.accessToken, current.userId)
                profile.value = profile.value?.copy(onboardedAt = Instant.now().toString())
            } catch (_: Exception) {
            }
        }
        store.onboardingSeen = true
        screen.value = AppScreen.Map
    }
}

fun NortiaViewModel.signOut() {
    val current = session.value
    if (recordingState.value.status != TrackRecorderStatus.IDLE) {
        cancelRecording()
    }
    store.clearSession()
    session.value = null
    profile.value = null
    account.value = null
    pendingMfaSession.value = null
    mfaFactors.value = emptyList()
    mfaEnrollment.value = null
    recoveryStatus.value = null
    recoveryCodes.value = emptyList()
    sessions.value = emptyList()
    savedPlaces.value = emptyList()
    notifications.value = emptyList()
    supportInbox.value = null
    supportMessages.value = null
    supportError.value = null
    tracks.value = emptyList()
    offlineRegions.value = emptyList()
    legalMissing.value = emptyList()
    storageUsage.value = null
    route.value = null
    routeDestination.value = null
    routeError.value = null
    selectedResult.value = null
    selectedPoint.value = null
    selectedPoi.value = null
    photoUrls.value = emptyMap()
    personalPlaceMarkers.value = emptyList()
    personalPlaceMarkersLoading.value = false
    personalPlaceMarkersError.value = null
    placeMarkerBusy.value = false
    placeMarkerImageModels.value = emptyMap()
    placeMarkerImageFiles.value = emptyMap()
    markerImageRequests.clear()
    PlaceMarkerImageCache.clear(app)
    File(app.filesDir, "place_markers_cache.json").delete()
    map()?.setSavedPlaces(emptyList())
    map()?.setPlaceMarkerData(emptyList(), emptyMap(), emptySet())
    map()?.setRoute(null)
    map()?.setSelectedPoint(null)
    map()?.setSearchResult(null)
    selectedMapTrackId.value = null
    map()?.setTracks(emptyList(), mapTracksVisible.value, null)
    NotificationWorker.cancel(app)
    NavigationForegroundService.stop(app)
    TrackStore.saveLocal(app, emptyList())
    store.pendingSettingsJson = null
    store.legalAcceptanceSignature = null
    viewModelScope.launch {
        OfflineQueue.clear(app)
        syncPendingCount()
    }
    screen.value = AppScreen.Map
    if (current != null) {
        viewModelScope.launch { ApiClient.signOutScope(current, "local") }
    }
}
