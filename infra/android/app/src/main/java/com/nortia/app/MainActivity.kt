package com.nortia.app

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.nortia.app.ui.AccountDangerScreen
import com.nortia.app.ui.LegalScreen
import com.nortia.app.ui.LoginScreen
import com.nortia.app.ui.MapScreen
import com.nortia.app.ui.MfaScreen
import com.nortia.app.ui.NavigationScreen
import com.nortia.app.ui.OfflineMapsScreen
import com.nortia.app.ui.RoutePacksScreen
import com.nortia.app.ui.OnboardingScreen
import com.nortia.app.ui.PlaceDetailScreen
import com.nortia.app.ui.PlaceFormScreen
import com.nortia.app.ui.PlaceMarkersScreen
import com.nortia.app.ui.PlacesScreen
import com.nortia.app.ui.RegisterScreen
import com.nortia.app.ui.RoutePlannerScreen
import com.nortia.app.ui.SecurityScreen
import com.nortia.app.ui.SettingsAboutScreen
import com.nortia.app.ui.SettingsAccessibilityScreen
import com.nortia.app.ui.SettingsMap3DScreen
import com.nortia.app.ui.SettingsMapColorProfileEditorScreen
import com.nortia.app.ui.SettingsMapColorProfilesScreen
import com.nortia.app.ui.SettingsManeuverScreen
import com.nortia.app.ui.SettingsMarkerScreen
import com.nortia.app.ui.SettingsScreen
import com.nortia.app.ui.SettingsStorageScreen
import com.nortia.app.ui.SettingsVehicleScreen
import com.nortia.app.ui.SettingsVoiceScreen
import com.nortia.app.ui.SupportScreen
import com.nortia.app.ui.TrackDetailScreen
import com.nortia.app.ui.TrackRecordScreen
import com.nortia.app.ui.TracksScreen
import com.nortia.app.ui.VerifyScreen
import com.nortia.app.ui.LocalAppLanguage
import com.nortia.app.ui.UpdateDialog
import com.nortia.app.ui.tr
import com.nortia.app.ui.trf
import com.nortia.app.ui.WhatsNewScreen
import com.nortia.app.ui.theme.NortiaTheme
import com.nortia.app.update.UpdateManager
import com.nortia.app.worker.NotificationWorker

class MainActivity : ComponentActivity() {
    private val vm: NortiaViewModel by viewModels()
    private var firstResume = true

    override fun onResume() {
        super.onResume()
        if (firstResume) {
            firstResume = false
        } else {
            vm.checkVersionsAndAnnouncements()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        NotificationWorker.ensureChannel(this)
        UpdateManager.ensureChannel(this)
        handleNotificationIntent(intent)
        setContent {
            val textLarge by vm.a11yTextLarge.collectAsState()
            val highContrast by vm.a11yHighContrast.collectAsState()
            val language by vm.language.collectAsState()
            CompositionLocalProvider(LocalAppLanguage provides language) {
                NortiaTheme(textLarge = textLarge, highContrast = highContrast) {
                    NortiaApp(vm)
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleNotificationIntent(intent)
    }

    private fun handleNotificationIntent(intent: Intent?) {
        if (intent?.getBooleanExtra(UpdateManager.EXTRA_OPEN_UPDATER, false) == true) {
            intent.removeExtra(UpdateManager.EXTRA_OPEN_UPDATER)
            vm.openUpdateDialog()
        }
        intent?.getStringExtra(NotificationWorker.EXTRA_SUPPORT_LINK)?.let { link ->
            intent.removeExtra(NotificationWorker.EXTRA_SUPPORT_LINK)
            vm.openSupportLink(link)
        }
    }
}

@Composable
fun NortiaApp(vm: NortiaViewModel) {
    val screen by vm.screen.collectAsState()
    val message by vm.message.collectAsState()
    val availableUpdate by vm.availableUpdate.collectAsState()
    val updateRequired by vm.updateRequired.collectAsState()
    val showUpdateDialog by vm.showUpdateDialog.collectAsState()
    val updateChecking by vm.updateChecking.collectAsState()
    val updateCheckError by vm.updateCheckError.collectAsState()
    val legalMissing by vm.legalMissing.collectAsState()
    val legalBusy by vm.legalBusy.collectAsState()
    val legalError by vm.legalError.collectAsState()
    val session by vm.session.collectAsState()
    val language = LocalAppLanguage.current
    val snackbarHostState = remember { SnackbarHostState() }

    LaunchedEffect(message) {
        val text = message
        if (text != null) {
            snackbarHostState.showSnackbar(text)
            vm.consumeMessage()
        }
    }

    Box(Modifier.fillMaxSize()) {
        when (val current = screen) {
            AppScreen.Map -> MapScreen(vm)
            AppScreen.Login -> LoginScreen(vm)
            AppScreen.Register -> RegisterScreen(vm)
            AppScreen.Verify -> VerifyScreen(vm)
            AppScreen.Onboarding -> OnboardingScreen(vm)
            AppScreen.Places -> PlacesScreen(vm)
            is AppScreen.PlaceMarkers -> PlaceMarkersScreen(current, vm)
            is AppScreen.PlaceDetail -> PlaceDetailScreen(current.placeId, vm)
            is AppScreen.PlaceForm -> PlaceFormScreen(current, vm)
            AppScreen.RoutePlanner -> RoutePlannerScreen(vm)
            AppScreen.Navigation -> NavigationScreen(vm)
            AppScreen.Settings -> SettingsScreen(vm)
            AppScreen.Mfa -> MfaScreen(vm)
            AppScreen.Tracks -> TracksScreen(vm)
            AppScreen.TrackRecord -> TrackRecordScreen(vm)
            is AppScreen.TrackDetail -> TrackDetailScreen(current.trackId, vm)
            AppScreen.OfflineMaps -> OfflineMapsScreen(vm)
            AppScreen.RoutePacks -> RoutePacksScreen(vm)
            AppScreen.Security -> SecurityScreen(vm)
            AppScreen.SettingsManeuver -> SettingsManeuverScreen(vm)
            AppScreen.SettingsMap3D -> SettingsMap3DScreen(vm)
            AppScreen.SettingsMapProfiles -> SettingsMapColorProfilesScreen(vm)
            is AppScreen.SettingsMapProfileEditor -> SettingsMapColorProfileEditorScreen(vm, current.profileId)
            AppScreen.SettingsMarker -> SettingsMarkerScreen(vm)
            AppScreen.SettingsVehicle -> SettingsVehicleScreen(vm)
            AppScreen.SettingsVoice -> SettingsVoiceScreen(vm)
            AppScreen.SettingsAccessibility -> SettingsAccessibilityScreen(vm)
            AppScreen.SettingsStorage -> SettingsStorageScreen(vm)
            AppScreen.SettingsAbout -> SettingsAboutScreen(vm)
            AppScreen.WhatsNew -> WhatsNewScreen(vm)
            is AppScreen.Support -> SupportScreen(current, vm)
            AppScreen.Legal -> LegalScreen(vm)
            AppScreen.DangerZone -> AccountDangerScreen(vm)
        }
        SnackbarHost(
            hostState = snackbarHostState,
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .navigationBarsPadding()
                .padding(bottom = 8.dp),
        )
    }

    if (showUpdateDialog || updateRequired) {
        UpdateDialog(
            vm = vm,
            info = availableUpdate,
            required = updateRequired,
            checking = updateChecking,
            checkError = updateCheckError,
            onDismiss = { vm.dismissUpdateDialog() },
            onRetry = { vm.retryUpdateCheck() },
            onDownload = { vm.startUpdateDownload(it) },
        )
    } else if (session != null && legalMissing.isNotEmpty() &&
        screen != AppScreen.Legal && screen != AppScreen.Login &&
        screen != AppScreen.Register && screen != AppScreen.Verify &&
        screen != AppScreen.Onboarding && screen != AppScreen.DangerZone
    ) {
        var checked by remember(legalMissing.map { it.id }) { mutableStateOf(false) }
        AlertDialog(
            onDismissRequest = {},
            title = { Text(tr("Actualizamos los documentos legales")) },
            text = {
                Column(Modifier.verticalScroll(rememberScrollState())) {
                    Text(
                        tr("Para seguir usando Nortia necesitamos que revises y aceptes las versiones actuales:"),
                        style = MaterialTheme.typography.bodyMedium,
                    )
                    Spacer(Modifier.height(8.dp))
                    legalMissing.forEach { doc ->
                        Text(
                            trf("• {0} (v{1})", doc.localizedTitle(language), doc.version),
                            fontWeight = FontWeight.Medium,
                            modifier = Modifier.padding(vertical = 2.dp),
                        )
                    }
                    Spacer(Modifier.height(8.dp))
                    TextButton(onClick = { vm.openLegal(screen) }) {
                        Text(tr("Leer documentos completos"))
                    }
                    if (!legalError.isNullOrBlank()) {
                        Text(legalError ?: "", color = MaterialTheme.colorScheme.error)
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(checked = checked, onCheckedChange = { checked = it })
                        Text(
                            tr("He leído y acepto los documentos actualizados."),
                            style = MaterialTheme.typography.bodySmall,
                            modifier = Modifier.weight(1f),
                        )
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = { vm.acceptLegalDocuments(legalMissing.map { it.id }) },
                    enabled = checked && !legalBusy,
                ) {
                    Text(tr(if (legalBusy) "Guardando…" else "Aceptar y continuar"))
                }
            },
            dismissButton = {
                TextButton(onClick = { vm.openLegal(screen) }) { Text(tr("Ver documentos")) }
            },
        )
    }
}
