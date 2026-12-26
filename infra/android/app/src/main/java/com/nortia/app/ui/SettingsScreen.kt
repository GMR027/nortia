package com.nortia.app.ui

import android.Manifest
import android.os.Build
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Place
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.nortia.app.AppScreen
import com.nortia.app.NortiaViewModel
import com.nortia.app.go
import com.nortia.app.openLegal
import com.nortia.app.openUpdateDialog
import com.nortia.app.setLanguage
import com.nortia.app.setErrorReportsEnabled
import com.nortia.app.setLocationConsent
import com.nortia.app.setMapStyle
import com.nortia.app.setNotificationsEnabled
import com.nortia.app.toggle3D
import com.nortia.app.data.AppConfig
import com.nortia.app.data.LocationHelper

@Composable
fun SettingsScreen(vm: NortiaViewModel) {
    val session by vm.session.collectAsState()
    val profile by vm.profile.collectAsState()
    val mapStyle by vm.mapStyle.collectAsState()
    val colorProfiles by vm.mapColorProfiles.collectAsState()
    val activeColorProfileId by vm.activeMapColorProfileId.collectAsState()
    val language by vm.language.collectAsState()
    val is3D by vm.is3D.collectAsState()
    val locationConsent by vm.locationConsent.collectAsState()
    val errorReports by vm.errorReportsEnabled.collectAsState()
    val notificationsEnabled by vm.notificationsEnabled.collectAsState()
    val locationLoading by vm.locationLoading.collectAsState()
    val pendingSync by vm.pendingSyncCount.collectAsState()
    var showSignOut by remember { mutableStateOf(false) }
    if (showSignOut) SignOutDialog(vm) { showSignOut = false }
    val offlineLocal by vm.offlineLocal.collectAsState()
    val latestVersion by vm.latestVersionNotice.collectAsState()
    val context = LocalContext.current
    val offlineReadyCount = offlineLocal.values.count { it.status == "ready" || it.status == "downloading" }
    val notificationPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) { }

    BackHandler { vm.go(AppScreen.Map) }

    Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .navigationBarsPadding(),
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .statusBarsPadding()
                    .padding(horizontal = 8.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                IconButton(onClick = { vm.go(AppScreen.Map) }) {
                    Icon(Icons.Default.ArrowBack, contentDescription = tr("Volver"))
                }
                Text(tr("Ajustes"),
                    style = MaterialTheme.typography.titleLarge,
                    modifier = Modifier.weight(1f),
                )
            }
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp),
            ) {
                // Cuenta
                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp),
                    color = MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                ) {
                    Column(Modifier.padding(14.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Surface(
                                shape = CircleShape,
                                color = MaterialTheme.colorScheme.surfaceVariant,
                                modifier = Modifier.size(46.dp),
                            ) {
                                Column(
                                    horizontalAlignment = Alignment.CenterHorizontally,
                                    verticalArrangement = Arrangement.Center,
                                ) {
                                    Icon(Icons.Default.Place, contentDescription = null)
                                }
                            }
                            Spacer(Modifier.width(12.dp))
                            Column(Modifier.weight(1f)) {
                                if (session == null) {
                                    Text(tr("Invitado"), fontWeight = FontWeight.SemiBold)
                                    Text(tr("Explora el mapa y crea una cuenta para guardar tus lugares."),
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                } else {
                                    Text(
                                        profile?.displayName?.takeIf { it.isNotBlank() }
                                            ?: session?.email?.substringBefore("@").orEmpty(),
                                        fontWeight = FontWeight.SemiBold,
                                    )
                                    Text(
                                        profile?.username?.let { "@$it" } ?: session?.email.orEmpty(),
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                            }
                        }
                        Spacer(Modifier.height(10.dp))
                        if (session == null) {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Button(
                                    onClick = { vm.go(AppScreen.Login) },
                                    modifier = Modifier.weight(1f),
                                    shape = RoundedCornerShape(12.dp),
                                ) { Text(tr("Entrar")) }
                                OutlinedButton(
                                    onClick = { vm.go(AppScreen.Register) },
                                    modifier = Modifier.weight(1f),
                                    shape = RoundedCornerShape(12.dp),
                                ) { Text(tr("Crear cuenta")) }
                            }
                        } else {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Button(
                                    onClick = { vm.go(AppScreen.Places) },
                                    modifier = Modifier.weight(1f),
                                    shape = RoundedCornerShape(12.dp),
                                ) { Text(tr("Mis lugares")) }
                                OutlinedButton(
                                    onClick = { vm.go(AppScreen.RoutePlanner) },
                                    modifier = Modifier.weight(1f),
                                    shape = RoundedCornerShape(12.dp),
                                ) { Text(tr("Nueva ruta")) }
                            }
                            Spacer(Modifier.height(8.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedButton(
                                    onClick = { vm.go(AppScreen.Tracks) },
                                    modifier = Modifier.weight(1f),
                                    shape = RoundedCornerShape(12.dp),
                                ) { Text(tr("Recorridos")) }
                                OutlinedButton(
                                    onClick = { vm.go(AppScreen.Security) },
                                    modifier = Modifier.weight(1f),
                                    shape = RoundedCornerShape(12.dp),
                                ) { Text(tr("Seguridad")) }
                            }
                            Spacer(Modifier.height(8.dp))
                            OutlinedButton(
                                onClick = { vm.go(AppScreen.PlaceMarkers(fromSettings = true)) },
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(12.dp),
                            ) { Text(tr("Mis marcadores")) }
                        }
                        Spacer(Modifier.height(8.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(
                                onClick = { vm.go(AppScreen.OfflineMaps) },
                                modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(12.dp),
                            ) { Text(tr("Mapas offline")) }
                            if (session == null) {
                                OutlinedButton(
                                    onClick = { vm.go(AppScreen.Tracks) },
                                    modifier = Modifier.weight(1f),
                                    shape = RoundedCornerShape(12.dp),
                                ) { Text(tr("Recorridos")) }
                            } else {
                                OutlinedButton(
                                    onClick = { vm.go(AppScreen.SettingsStorage) },
                                    modifier = Modifier.weight(1f),
                                    shape = RoundedCornerShape(12.dp),
                                ) { Text(tr("Almacenamiento")) }
                            }
                        }
                        if (latestVersion != null) {
                            Spacer(Modifier.height(10.dp))
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = MaterialTheme.colorScheme.primary.copy(alpha = 0.12f),
                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.45f)),
                            ) {
                                Row(Modifier.padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                                    Column(Modifier.weight(1f)) {
                                        Text(trf("Nueva versión {0}", latestVersion!!.version), fontWeight = FontWeight.SemiBold)
                                        Text(
                                            latestVersion!!.localizedNotes(language).takeIf { it.isNotBlank() }
                                                ?: tr("Consulta las novedades."),
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                    }
                                    TextButton(onClick = { vm.openUpdateDialog() }) { Text(tr("Actualizar")) }
                                    TextButton(onClick = { vm.go(AppScreen.WhatsNew) }) { Text(tr("Ver")) }
                                }
                            }
                        }
                    }
                }

                Spacer(Modifier.height(12.dp))
                // Idioma
                SettingsCard(title = tr("Idioma")) {
                    Text(
                        tr("Elige el idioma de la interfaz. Se aplica al instante y se sincroniza con tu cuenta."),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Row(
                        modifier = Modifier.padding(top = 8.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        FilterChip(
                            selected = language == "es",
                            onClick = { vm.setLanguage("es") },
                            label = { Text("Español") },
                        )
                        FilterChip(
                            selected = language == "en",
                            onClick = { vm.setLanguage("en") },
                            label = { Text("English") },
                        )
                    }
                }

                Spacer(Modifier.height(12.dp))
                // Mapa
                SettingsCard(title = tr("Mapa")) {
                    Text(tr("Estilo del mapa"), style = MaterialTheme.typography.labelLarge)
                    val styles = listOf(
                        "mercedes2013" to tr("Nortia Design"),
                        "dark" to tr("Noche"),
                        "satellite" to tr("Satélite"),
                    )
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState())
                            .padding(vertical = 4.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        styles.forEach { (id, label) ->
                            FilterChip(
                                selected = activeColorProfileId == null && mapStyle == id,
                                onClick = { vm.setMapStyle(id) },
                                label = { Text(label) },
                            )
                        }
                    }
                    val activeProfile = colorProfiles.firstOrNull { it.id == activeColorProfileId }
                    if (activeProfile != null) {
                        Text(
                            trf("Perfil activo: {0}", activeProfile.name),
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.padding(top = 2.dp),
                        )
                    }
                    Spacer(Modifier.height(4.dp))
                    Surface(
                        onClick = { vm.go(AppScreen.SettingsMapProfiles) },
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(12.dp),
                        color = MaterialTheme.colorScheme.surfaceContainerHigh,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(Modifier.weight(1f)) {
                                Text(
                                    tr("Perfiles de color"),
                                    style = MaterialTheme.typography.labelLarge,
                                    fontWeight = FontWeight.SemiBold,
                                )
                                Text(
                                    tr("Crea y guarda paletas personalizadas sobre Nortia Design o Noche."),
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            Text(
                                "›",
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                    HorizontalDivider(Modifier.padding(vertical = 6.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(tr("Mapa en 3D"), fontWeight = FontWeight.Medium)
                            Text(tr("Inclina el mapa para ver el relieve y las construcciones."),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        Switch(checked = is3D, onCheckedChange = { vm.toggle3D() })
                    }
                }

                Spacer(Modifier.height(12.dp))
                // Navegación y ajustes avanzados
                SettingsCard(title = tr("Navegación y ajustes avanzados")) {
                    SettingsLinkRow(tr("Vista de maniobra"), tr("Vista 2D, disparadores y duración")) {
                        vm.go(AppScreen.SettingsManeuver)
                    }
                    HorizontalDivider()
                    SettingsLinkRow(tr("Mapa 3D e inmersivo"), tr("Inclina el mapa para ver relieve y edificios.")) {
                        vm.go(AppScreen.SettingsMap3D)
                    }
                    HorizontalDivider()
                    SettingsLinkRow(tr("Marcador del vehículo"), tr("Presets, tamaño y PNG personalizado")) {
                        vm.go(AppScreen.SettingsMarker)
                    }
                    HorizontalDivider()
                    SettingsLinkRow(tr("Vehículo y camión"), tr("Medidas para Valhalla y autonomía de ebici")) {
                        vm.go(AppScreen.SettingsVehicle)
                    }
                    HorizontalDivider()
                    SettingsLinkRow(tr("Voz y navegación"), tr("Idioma, velocidad, volumen y motor TTS")) {
                        vm.go(AppScreen.SettingsVoice)
                    }
                    HorizontalDivider()
                    SettingsLinkRow(tr("Accesibilidad"), tr("Texto grande, alto contraste y reducir animaciones")) {
                        vm.go(AppScreen.SettingsAccessibility)
                    }
                    HorizontalDivider()
                    SettingsLinkRow(
                        tr("Almacenamiento y sincronización"),
                        if (pendingSync > 0) trf("{0} pendiente(s) · cuota, caché y cola offline", pendingSync)
                        else tr("Cuota, caché, cola offline y sincronización"),
                    ) { vm.go(AppScreen.SettingsStorage) }
                    HorizontalDivider()
                    SettingsLinkRow(
                        tr("Mapas sin conexión"),
                        if (offlineReadyCount > 0) trf("{0} región(es) en este dispositivo", offlineReadyCount)
                        else tr("Descarga regiones o la zona visible del mapa"),
                    ) { vm.go(AppScreen.OfflineMaps) }
                    HorizontalDivider()
                    SettingsLinkRow(
                        tr("Rutas sin conexión"),
                        tr("Descarga paquetes de Valhalla para calcular rutas sin internet"),
                    ) { vm.go(AppScreen.RoutePacks) }
                }

                Spacer(Modifier.height(12.dp))
                // Privacidad y ubicación
                SettingsCard(title = tr("Privacidad y ubicación")) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(tr("Permitir usar mi ubicación"), fontWeight = FontWeight.Medium)
                            Text(tr("Se usa para centrar el mapa y mostrar tu ciudad. Si lo desactivas, el panel muestra Nortia."),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        Switch(
                            checked = locationConsent,
                            onCheckedChange = { vm.setLocationConsent(it) },
                        )
                    }
                    if (locationConsent && !LocationHelper.hasPermission(context)) {
                        Spacer(Modifier.height(6.dp))
                        OutlinedButton(
                            onClick = { vm.go(AppScreen.Map) },
                            shape = RoundedCornerShape(12.dp),
                        ) { Text(tr("Conceder permiso en el mapa")) }
                    }
                    if (locationLoading) {
                        Row(
                            modifier = Modifier.padding(top = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
                            Spacer(Modifier.width(8.dp))
                            Text(tr("Obteniendo ubicación…"), style = MaterialTheme.typography.bodySmall)
                        }
                    }
                    Spacer(Modifier.height(12.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(tr("Enviar informes de errores"), fontWeight = FontWeight.Medium)
                            Text(tr("Si la app se cierra sola, envía el error, la versión y la pantalla. No incluye tu cuenta, tu ubicación ni tus búsquedas."),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        Switch(
                            checked = errorReports,
                            onCheckedChange = { vm.setErrorReportsEnabled(it) },
                        )
                    }
                }

                Spacer(Modifier.height(12.dp))
                // Notificaciones
                SettingsCard(title = tr("Notificaciones")) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(tr("Avisos locales"), fontWeight = FontWeight.Medium)
                            Text(tr("Comprueba periódicamente avisos nuevos y muestra una notificación de Android."),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        Switch(
                            checked = notificationsEnabled,
                            onCheckedChange = { vm.setNotificationsEnabled(it) },
                        )
                    }
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        Spacer(Modifier.height(6.dp))
                        OutlinedButton(
                            onClick = { notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS) },
                            shape = RoundedCornerShape(12.dp),
                        ) { Text(tr("Permitir notificaciones de Android")) }
                    }
                }

                Spacer(Modifier.height(12.dp))
                // Legal y acerca de
                SettingsCard(title = tr("Acerca de y legal")) {
                    Text(trf("Nortia {0}", AppConfig.APP_VERSION_NAME), fontWeight = FontWeight.SemiBold)
                    Text(tr("Mapas y navegación simples, con datos libres de OpenStreetMap."),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(bottom = 6.dp),
                    )
                    LegalRow(tr("Soporte")) { vm.go(AppScreen.Support()) }
                    HorizontalDivider()
                    if (profile?.isTeam == true) {
                        LegalRow(tr("Bandeja de soporte")) { vm.go(AppScreen.Support(team = true)) }
                        HorizontalDivider()
                    }
                    LegalRow(tr("Novedades")) { vm.go(AppScreen.WhatsNew) }
                    HorizontalDivider()
                    LegalRow(tr("Documentos legales nativos")) { vm.openLegal(AppScreen.Settings) }
                    HorizontalDivider()
                    LegalRow(tr("Acerca de Nortia")) { vm.go(AppScreen.SettingsAbout) }
                    HorizontalDivider()
                    LegalRow(tr("Créditos y atribución")) { context.openExternal("https://www.openstreetmap.org/copyright") }
                    if (session != null) {
                        HorizontalDivider()
                        LegalRow(tr("Exportar datos y eliminar cuenta")) { vm.go(AppScreen.DangerZone) }
                    }
                }

                Spacer(Modifier.height(14.dp))
                if (session != null) {
                    OutlinedButton(
                        onClick = { showSignOut = true },
                        modifier = Modifier.fillMaxWidth().height(50.dp),
                        shape = RoundedCornerShape(12.dp),
                    ) { Text(tr("Cerrar sesión")) }
                }
                Spacer(Modifier.height(24.dp))
            }
        }
    }
}

@Composable
private fun SettingsCard(title: String, content: @Composable androidx.compose.foundation.layout.ColumnScope.() -> Unit) {
    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(14.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
    ) {
        Column(Modifier.padding(14.dp)) {
            Text(
                title,
                style = MaterialTheme.typography.titleMedium,
                color = MaterialTheme.colorScheme.primary,
                modifier = Modifier.padding(bottom = 8.dp),
            )
            content()
        }
    }
}

@Composable
private fun SettingsLinkRow(title: String, subtitle: String, onClick: () -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(title, fontWeight = FontWeight.Medium)
            Text(
                subtitle,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        Text("›", style = MaterialTheme.typography.titleLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
private fun LegalRow(label: String, onClick: () -> Unit) {
    Text(
        label,
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(vertical = 10.dp),
        color = MaterialTheme.colorScheme.onSurface,
    )
}
