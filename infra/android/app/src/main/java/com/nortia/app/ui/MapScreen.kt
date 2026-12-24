package com.nortia.app.ui

import android.Manifest
import android.content.Context
import android.content.res.Configuration
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ArrowForward
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Place
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DrawerValue
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.ModalNavigationDrawer
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDrawerState
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import com.nortia.app.AppScreen
import com.nortia.app.NortiaViewModel
import com.nortia.app.attachMapController
import com.nortia.app.clearRoute
import com.nortia.app.closeMapTrackSelection
import com.nortia.app.detachMapController
import com.nortia.app.go
import com.nortia.app.initialMapCamera
import com.nortia.app.mapZoomIn
import com.nortia.app.mapZoomOut
import com.nortia.app.markAllNotificationsRead
import com.nortia.app.markNotificationRead
import com.nortia.app.openPlaceFormFromMap
import com.nortia.app.openPlaceFormFromPoi
import com.nortia.app.openRoutePlanner
import com.nortia.app.openRouteTo
import com.nortia.app.openTrackAsRoute
import com.nortia.app.openSupportLink
import com.nortia.app.openUpdateDialog
import com.nortia.app.selectRouteOption
import com.nortia.app.setJunctionDistance
import com.nortia.app.setJunctionDuration
import com.nortia.app.setJunctionMode
import com.nortia.app.setJunctionTrigger
import com.nortia.app.setLocationConsent
import com.nortia.app.setMapColorProfile
import com.nortia.app.setMapStyle
import com.nortia.app.setVoiceMuted
import com.nortia.app.showMessage
import com.nortia.app.startNavigation
import com.nortia.app.toggle3D
import com.nortia.app.toggleMapTracks
import com.nortia.app.data.AppNotification
import com.nortia.app.data.GeoPoint
import com.nortia.app.data.GeocodeResult
import com.nortia.app.data.LocationHelper
import com.nortia.app.data.Poi
import com.nortia.app.data.Track
import com.nortia.app.data.TrackRecorderStatus
import com.nortia.app.data.formatDistance
import com.nortia.app.data.formatDuration
import com.nortia.app.map.NortiaMapView
import com.nortia.app.ui.theme.Amber
import com.nortia.app.ui.theme.Navy
import com.nortia.app.ui.theme.NavyDeep
import com.nortia.app.ui.theme.Paper
import com.nortia.app.ui.theme.Silver
import kotlinx.coroutines.launch

fun Context.openExternal(url: String) {
    try {
        startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
    } catch (_: Exception) {
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MapScreen(vm: NortiaViewModel) {
    val context = LocalContext.current
    val focusManager = LocalFocusManager.current
    val keyboardController = LocalSoftwareKeyboardController.current
    val area by vm.areaLabel.collectAsState()
    val categories by vm.categories.collectAsState()
    var showSignOut by remember { mutableStateOf(false) }
    if (showSignOut) SignOutDialog(vm) { showSignOut = false }
    val searchQuery by vm.searchQuery.collectAsState()
    val searchResults by vm.searchResults.collectAsState()
    val searchLoading by vm.searchLoading.collectAsState()
    val searchError by vm.searchError.collectAsState()
    val selectedPoint by vm.selectedPoint.collectAsState()
    val selectedPoi by vm.selectedPoi.collectAsState()
    val selectedResult by vm.selectedResult.collectAsState()
    val route by vm.route.collectAsState()
    val routeOptions by vm.routeOptions.collectAsState()
    val vehicle by vm.vehicleProfile.collectAsState()
    val is3D by vm.is3D.collectAsState()
    val session by vm.session.collectAsState()
    val profile by vm.profile.collectAsState()
    val notifications by vm.notifications.collectAsState()
    val locationLoading by vm.locationLoading.collectAsState()
    val locationConsent by vm.locationConsent.collectAsState()
    val junction by vm.junctionSettings.collectAsState()
    val muted by vm.voiceMuted.collectAsState()
    val mapStyle by vm.mapStyle.collectAsState()
    val colorProfiles by vm.mapColorProfiles.collectAsState()
    val activeColorProfileId by vm.activeMapColorProfileId.collectAsState()
    val mapTracksVisible by vm.mapTracksVisible.collectAsState()
    val selectedMapTrackId by vm.selectedMapTrackId.collectAsState()
    val tracks by vm.tracks.collectAsState()
    val recording by vm.recordingState.collectAsState()
    val selectedMapTrack = tracks.firstOrNull { it.id == selectedMapTrackId }
    val unreadCount = notifications.count { it.readAt == null }
    val configuration = LocalConfiguration.current
    val landscape = configuration.orientation == Configuration.ORIENTATION_LANDSCAPE ||
        configuration.screenWidthDp > configuration.screenHeightDp

    var panelExpanded by remember { mutableStateOf(false) }
    var showPlacesSheet by remember { mutableStateOf(false) }
    var showNotificationsSheet by remember { mutableStateOf(false) }
    val drawerState = rememberDrawerState(DrawerValue.Closed)
    val scope = rememberCoroutineScope()

    BackHandler(enabled = drawerState.isOpen) {
        scope.launch { drawerState.close() }
    }

    val locationPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions(),
    ) { result ->
        if (result.values.any { it }) vm.requestLocation() else vm.onLocationPermissionDenied()
    }

    fun askLocation() {
        // Pulsar el botón es pedir la ubicación: se activa y se avisa cómo apagarla.
        if (!vm.locationConsent.value) {
            vm.setLocationConsent(true)
            vm.showMessage("Ubicación activada. Puedes apagarla en Ajustes.")
        }
        if (LocationHelper.hasPermission(context)) {
            vm.requestLocation()
        } else {
            locationPermissionLauncher.launch(
                arrayOf(
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION,
                ),
            )
        }
    }

    val notificationPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) { }

    LaunchedEffect(Unit) {
        if (locationConsent) {
            if (LocationHelper.hasPermission(context)) {
                vm.requestLocation()
            } else {
                locationPermissionLauncher.launch(
                    arrayOf(
                        Manifest.permission.ACCESS_FINE_LOCATION,
                        Manifest.permission.ACCESS_COARSE_LOCATION,
                    ),
                )
            }
        }
        if (session != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED
        ) {
            notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }

    ModalNavigationDrawer(
        drawerState = drawerState,
        gesturesEnabled = drawerState.isOpen,
        drawerContent = {
            val accountName = if (session == null) {
                null
            } else {
                profile?.displayName?.takeIf { it.isNotBlank() }
                    ?: session?.email?.substringBefore("@").orEmpty()
            }
            MapDrawerContent(
                area = area,
                muted = muted,
                onMutedChange = { vm.setVoiceMuted(it) },
                junction = junction,
                onModeChange = { vm.setJunctionMode(it) },
                onTriggerChange = { vm.setJunctionTrigger(it) },
                onDistanceChange = { vm.setJunctionDistance(it) },
                onDurationChange = { vm.setJunctionDuration(it) },
                mapStyle = mapStyle,
                colorProfiles = colorProfiles,
                activeColorProfileId = activeColorProfileId,
                onSelectMapStyle = { vm.setMapStyle(it) },
                onSelectColorProfile = { vm.setMapColorProfile(it) },
                onManageProfiles = { vm.go(AppScreen.SettingsMapProfiles) },
                unreadCount = unreadCount,
                onOpenNotifications = { showNotificationsSheet = true },
                onOpenPlaces = { showPlacesSheet = true },
                onOpenTracks = { vm.go(AppScreen.Tracks) },
                onOpenOfflineMaps = { vm.go(AppScreen.OfflineMaps) },
                onOpenSettings = { vm.go(AppScreen.Settings) },
                accountName = accountName,
                onSignIn = {
                    scope.launch { drawerState.close() }
                    vm.go(AppScreen.Login)
                },
                onRegister = {
                    scope.launch { drawerState.close() }
                    vm.go(AppScreen.Register)
                },
                onSignOut = {
                    scope.launch { drawerState.close() }
                    showSignOut = true
                },
                onClose = { scope.launch { drawerState.close() } },
            )
        },
    ) {
        Box(Modifier.fillMaxSize()) {
            NortiaMapView(
            modifier = Modifier.fillMaxSize(),
            initialCamera = remember { vm.initialMapCamera() },
            onReady = { vm.attachMapController(it) },
            onRelease = { vm.detachMapController(it) },
        )

        // Panel superior compacto + menú
        Row(
            modifier = Modifier
                .align(Alignment.TopStart)
                .fillMaxWidth()
                .statusBarsPadding()
                .padding(start = 12.dp, end = 12.dp, top = 12.dp),
            verticalAlignment = Alignment.Top,
        ) {
            Box(Modifier.weight(1f)) {
                Surface(
                    modifier = Modifier
                        .widthIn(max = if (landscape) 430.dp else 520.dp)
                        .fillMaxWidth(),
                    shape = RoundedCornerShape(18.dp),
                    color = MaterialTheme.colorScheme.surface.copy(alpha = 0.94f),
                    contentColor = MaterialTheme.colorScheme.onSurface,
                    shadowElevation = 6.dp,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.7f)),
                ) {
                    Column(Modifier.padding(horizontal = 12.dp, vertical = 4.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                text = area,
                                style = MaterialTheme.typography.titleSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier
                                    .weight(1f)
                                    .clickable { panelExpanded = !panelExpanded },
                            )
                            IconButton(
                                onClick = { panelExpanded = !panelExpanded },
                                modifier = Modifier.size(40.dp),
                            ) {
                                Icon(
                                    if (panelExpanded) Icons.Default.KeyboardArrowUp else Icons.Default.KeyboardArrowDown,
                                    contentDescription = tr(if (panelExpanded) "Ocultar panel" else "Mostrar panel"),
                                )
                            }
                        }

                        if (panelExpanded) {
                            OutlinedTextField(
                                value = searchQuery,
                                onValueChange = vm::onSearchQueryChange,
                                modifier = Modifier.fillMaxWidth(),
                                singleLine = true,
                                placeholder = { Text(tr("Buscar dirección o lugar")) },
                                leadingIcon = {
                                    Icon(Icons.Default.Search, contentDescription = null)
                                },
                                trailingIcon = {
                                    when {
                                        searchLoading -> CircularProgressIndicator(
                                            modifier = Modifier.size(20.dp),
                                            strokeWidth = 2.dp,
                                        )
                                        searchQuery.isNotEmpty() -> IconButton(onClick = vm::clearSearch) {
                                            Icon(Icons.Default.Close, contentDescription = tr("Borrar búsqueda"))
                                        }
                                    }
                                },
                                shape = RoundedCornerShape(14.dp),
                            )

                            if (searchLoading && searchQuery.trim().length >= 3 && searchResults.isEmpty()) {
                                Text(
                                    tr("Buscando…"),
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.padding(top = 6.dp),
                                )
                            }
                            searchError?.let { error ->
                                Text(
                                    error,
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.error,
                                    modifier = Modifier.padding(top = 6.dp),
                                )
                            }
                            if (searchResults.isNotEmpty()) {
                                Surface(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(top = 6.dp),
                                    shape = RoundedCornerShape(12.dp),
                                    color = MaterialTheme.colorScheme.surfaceContainerHigh,
                                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                                ) {
                                    Column {
                                        searchResults.forEachIndexed { index, result ->
                                            Column(
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .clickable {
                                                        focusManager.clearFocus()
                                                        keyboardController?.hide()
                                                        vm.selectSearchResult(result)
                                                    }
                                                    .padding(horizontal = 12.dp, vertical = 9.dp),
                                            ) {
                                                Text(result.label, fontWeight = FontWeight.SemiBold)
                                                result.detail?.let {
                                                    Text(
                                                        it,
                                                        style = MaterialTheme.typography.bodySmall,
                                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                    )
                                                }
                                            }
                                            if (index != searchResults.lastIndex) HorizontalDivider()
                                        }
                                    }
                                }
                            }

                            Spacer(Modifier.height(8.dp))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                Button(
                                    onClick = { vm.openPlaceFormFromMap() },
                                    modifier = Modifier
                                        .weight(1f)
                                        .height(38.dp),
                                    shape = RoundedCornerShape(10.dp),
                                    contentPadding = PaddingValues(horizontal = 6.dp),
                                ) {
                                    Text(
                                        tr("Guardar lugar"),
                                        style = MaterialTheme.typography.labelMedium,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                                FilledTonalButton(
                                    onClick = { showPlacesSheet = true },
                                    modifier = Modifier
                                        .weight(1f)
                                        .height(38.dp),
                                    shape = RoundedCornerShape(10.dp),
                                    contentPadding = PaddingValues(horizontal = 6.dp),
                                ) {
                                    Text(
                                        tr("Lugares"),
                                        style = MaterialTheme.typography.labelMedium,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                                OutlinedButton(
                                    onClick = {
                                        val dest = selectedResult?.let {
                                            GeocodeResult(it.id, it.label, it.detail, it.lat, it.lng, it.type)
                                        } ?: selectedPoi?.let {
                                            GeocodeResult(it.id, it.name, it.address, it.lat, it.lng, null)
                                        } ?: selectedPoint?.let {
                                            GeocodeResult("point", com.nortia.app.i18n.Strings.tr("Punto seleccionado"), null, it.lat, it.lng, null)
                                        }
                                        vm.openRoutePlanner(dest)
                                    },
                                    modifier = Modifier
                                        .weight(1f)
                                        .height(38.dp),
                                    shape = RoundedCornerShape(10.dp),
                                    contentPadding = PaddingValues(horizontal = 6.dp),
                                ) {
                                    Text(
                                        tr("Ruta"),
                                        style = MaterialTheme.typography.labelMedium,
                                        maxLines = 1,
                                    )
                                }
                            }
                            Spacer(Modifier.height(8.dp))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                FilterChip(
                                    selected = mapTracksVisible,
                                    onClick = { vm.toggleMapTracks() },
                                    label = { Text(tr("Recorridos")) },
                                )
                                Text(
                                    tr(if (mapTracksVisible) "Recorridos visibles en el mapa" else "Recorridos ocultos"),
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                            Spacer(Modifier.height(4.dp))
                        }
                    }
                }
            }
            Spacer(Modifier.width(8.dp))
            NavigationMenuButton(
                hasBadge = unreadCount > 0,
                onClick = { scope.launch { drawerState.open() } },
            )
        }

        // Controles del mapa
        Column(
            modifier = Modifier
                .align(Alignment.CenterEnd)
                .offset(y = 64.dp)
                .padding(end = 12.dp)
                .width(58.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
            horizontalAlignment = Alignment.End,
        ) {
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = MaterialTheme.colorScheme.surface.copy(alpha = 0.95f),
                contentColor = MaterialTheme.colorScheme.onSurface,
                shadowElevation = 6.dp,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
            ) {
                IconButton(onClick = { askLocation() }, enabled = !locationLoading) {
                    if (locationLoading) {
                        CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp)
                    } else {
                        Icon(Icons.Default.LocationOn, contentDescription = tr("Mi ubicación"))
                    }
                }
            }
            Surface(
                modifier = Modifier.width(58.dp),
                shape = RoundedCornerShape(14.dp),
                color = MaterialTheme.colorScheme.surface.copy(alpha = 0.95f),
                contentColor = MaterialTheme.colorScheme.onSurface,
                shadowElevation = 6.dp,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    TextButton(
                        onClick = { vm.toggle3D() },
                        modifier = Modifier.width(56.dp),
                        contentPadding = androidx.compose.foundation.layout.PaddingValues(0.dp),
                    ) {
                        Text(if (is3D) "2D" else "3D", fontWeight = FontWeight.Bold)
                    }
                    HorizontalDivider()
                    IconButton(onClick = { vm.mapZoomIn() }, modifier = Modifier.size(56.dp)) {
                        Text("+", style = MaterialTheme.typography.titleLarge, color = MaterialTheme.colorScheme.onSurface)
                    }
                    HorizontalDivider()
                    IconButton(onClick = { vm.mapZoomOut() }, modifier = Modifier.size(56.dp)) {
                        Text("−", style = MaterialTheme.typography.titleLarge, color = MaterialTheme.colorScheme.onSurface)
                    }
                }
            }
        }

        // Tarjetas inferiores compactas
        val hasBottomCard = route != null || selectedMapTrack != null ||
            selectedPoi != null || selectedResult != null || selectedPoint != null ||
            recording.status != TrackRecorderStatus.IDLE
        Column(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .navigationBarsPadding()
                .padding(start = 12.dp, end = 12.dp, bottom = if (landscape) 8.dp else 12.dp)
                .widthIn(max = if (landscape) 620.dp else 520.dp)
                .fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            if (recording.status != TrackRecorderStatus.IDLE) {
                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp),
                    color = MaterialTheme.colorScheme.surface.copy(alpha = 0.97f),
                    contentColor = MaterialTheme.colorScheme.onSurface,
                    shadowElevation = 6.dp,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(Modifier.weight(1f)) {
                            Text(
                                tr(if (recording.status == TrackRecorderStatus.RECORDING) "● Grabando recorrido" else "Ⅱ Grabación en pausa"),
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.SemiBold,
                                color = if (recording.status == TrackRecorderStatus.RECORDING) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.tertiary,
                            )
                            Text(
                                "${formatDistance(recording.distanceM)} · ${formatDuration(recording.elapsedS)} · ${recording.points} pts",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                        TextButton(onClick = { vm.go(AppScreen.TrackRecord) }) {
                            Text(tr("Ver grabación"))
                        }
                    }
                }
            }

            val currentRoute = route
            if (currentRoute != null) {
                if (routeOptions.size > 1) {
                    Row(
                        modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        routeOptions.forEachIndexed { index, option ->
                            val selected = option === currentRoute
                            Surface(
                                onClick = { vm.selectRouteOption(option) },
                                selected = selected,
                                shape = RoundedCornerShape(10.dp),
                                color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surface,
                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                                shadowElevation = 4.dp,
                            ) {
                                Text(
                                    "${trf("Ruta {0}", index + 1)} · ${formatDuration(option.durationSeconds)} · ${formatDistance(option.distanceMeters)}",
                                    style = MaterialTheme.typography.labelMedium,
                                    maxLines = 1,
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 14.dp),
                                )
                            }
                        }
                    }
                }
                val rangeExceeded = if (currentRoute.mode == "ebike") {
                    vehicle.exceedsEbikeRange(currentRoute.distanceMeters)
                } else {
                    false
                }
                if (rangeExceeded != false) {
                    Surface(
                        modifier = Modifier.fillMaxWidth(),
                        onClick = { vm.go(AppScreen.SettingsVehicle) },
                        shape = RoundedCornerShape(10.dp),
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.error.copy(alpha = 0.6f)),
                    ) {
                        Text(
                            if (rangeExceeded == true) {
                                trf("Esta ruta supera la autonomía de tu ebici ({0} km).", vehicle.ebikeRangeKm?.toInt() ?: 0)
                            } else {
                                tr("Configura la autonomía de tu ebici para saber si te alcanza la batería.")
                            },
                            style = MaterialTheme.typography.bodySmall,
                            modifier = Modifier.padding(12.dp),
                        )
                    }
                }
                BottomInfoCard(
                    title = trf("Ruta a {0}", currentRoute.destination),
                    subtitle = "${formatDistance(currentRoute.distanceMeters)} · ${formatDuration(currentRoute.durationSeconds)}",
                    landscape = landscape,
                ) {
                    Button(
                        onClick = { vm.startNavigation() },
                        modifier = if (landscape) Modifier.height(36.dp) else Modifier.weight(1f).height(40.dp),
                        shape = RoundedCornerShape(10.dp),
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 0.dp),
                    ) {
                        if (!landscape) {
                            Icon(Icons.Default.PlayArrow, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(4.dp))
                        }
                        Text(
                            tr("Iniciar navegación"),
                            style = if (landscape) MaterialTheme.typography.labelMedium else MaterialTheme.typography.labelLarge,
                            maxLines = 1,
                        )
                    }
                    OutlinedButton(
                        onClick = { vm.clearRoute() },
                        modifier = if (landscape) Modifier.height(36.dp) else Modifier.height(40.dp),
                        shape = RoundedCornerShape(10.dp),
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 0.dp),
                    ) {
                        Text(
                            tr("Cancelar"),
                            style = if (landscape) MaterialTheme.typography.labelMedium else MaterialTheme.typography.labelLarge,
                            maxLines = 1,
                        )
                    }
                }
            } else if (selectedMapTrack != null) {
                val track = selectedMapTrack
                if (track.waypoints.isNotEmpty()) {
                    Surface(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(14.dp),
                        color = MaterialTheme.colorScheme.surface.copy(alpha = 0.97f),
                        contentColor = MaterialTheme.colorScheme.onSurface,
                        shadowElevation = 6.dp,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                    ) {
                        Column(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp)) {
                            Text(
                                tr("Puntos del recorrido"),
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.SemiBold,
                            )
                            Spacer(Modifier.height(6.dp))
                            Row(
                                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                track.waypoints.forEachIndexed { index, waypoint ->
                                    OutlinedButton(
                                        onClick = { vm.openRouteTo(waypoint.lat, waypoint.lng, waypoint.label) },
                                        modifier = Modifier.height(38.dp),
                                        shape = RoundedCornerShape(10.dp),
                                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 0.dp),
                                    ) {
                                        Text(
                                            waypoint.label?.trim()?.takeIf { it.isNotEmpty() }
                                                ?: trf("Punto {0}", index + 1),
                                            style = MaterialTheme.typography.labelMedium,
                                            maxLines = 1,
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
                BottomInfoCard(
                    title = track.name,
                    subtitle = "${formatDistance(track.distanceM)} · ${formatDuration(track.durationS)} · ${trf("{0} puntos marcados", track.waypoints.size)}",
                    landscape = landscape,
                ) {
                    Button(
                        onClick = { vm.openTrackAsRoute(track) },
                        modifier = if (landscape) Modifier.height(36.dp) else Modifier.weight(1f).height(40.dp),
                        shape = RoundedCornerShape(10.dp),
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 0.dp),
                    ) {
                        Text(
                            tr("Usar como ruta"),
                            style = if (landscape) MaterialTheme.typography.labelMedium else MaterialTheme.typography.labelLarge,
                            maxLines = 1,
                        )
                    }
                    OutlinedButton(
                        onClick = { vm.go(AppScreen.TrackDetail(track.id)) },
                        modifier = if (landscape) Modifier.height(36.dp) else Modifier.weight(1f).height(40.dp),
                        shape = RoundedCornerShape(10.dp),
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 0.dp),
                    ) {
                        Text(
                            tr("Ver recorrido"),
                            style = if (landscape) MaterialTheme.typography.labelMedium else MaterialTheme.typography.labelLarge,
                            maxLines = 1,
                        )
                    }
                    TextButton(
                        onClick = { vm.closeMapTrackSelection() },
                        modifier = if (landscape) Modifier.height(36.dp) else Modifier.height(40.dp),
                        contentPadding = PaddingValues(horizontal = 6.dp, vertical = 0.dp),
                    ) {
                        Text(tr("Cerrar"), style = MaterialTheme.typography.labelMedium, maxLines = 1)
                    }
                }
            } else if (selectedPoi != null) {
                val poi = selectedPoi!!
                BottomInfoCard(
                    title = poi.name,
                    subtitle = listOfNotNull(categoryName(categories, poi.category, LocalAppLanguage.current), poi.address).joinToString(" · "),
                    landscape = landscape,
                ) {
                    Button(
                        onClick = { vm.openPlaceFormFromPoi(poi) },
                        modifier = if (landscape) Modifier.height(36.dp) else Modifier.weight(1f).height(40.dp),
                        shape = RoundedCornerShape(10.dp),
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 0.dp),
                    ) {
                        Text(
                            tr("Guardar lugar"),
                            style = if (landscape) MaterialTheme.typography.labelMedium else MaterialTheme.typography.labelLarge,
                            maxLines = 1,
                        )
                    }
                    OutlinedButton(
                        onClick = {
                            vm.openRoutePlanner(
                                GeocodeResult(poi.id, poi.name, poi.address, poi.lat, poi.lng, null),
                            )
                        },
                        modifier = if (landscape) Modifier.height(36.dp) else Modifier.weight(1f).height(40.dp),
                        shape = RoundedCornerShape(10.dp),
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 0.dp),
                    ) {
                        Text(
                            tr("Ruta"),
                            style = if (landscape) MaterialTheme.typography.labelMedium else MaterialTheme.typography.labelLarge,
                            maxLines = 1,
                        )
                    }
                }
            } else if (selectedResult != null) {
                val result = selectedResult!!
                BottomInfoCard(
                    title = result.label,
                    subtitle = result.detail ?: "${result.lat}, ${result.lng}",
                    landscape = landscape,
                ) {
                    Button(
                        onClick = {
                            vm.openPlaceFormFromMap(
                                GeoPoint(result.lat, result.lng),
                                initialName = result.label,
                                initialAddress = result.detail,
                            )
                        },
                        modifier = if (landscape) Modifier.height(36.dp) else Modifier.weight(1f).height(40.dp),
                        shape = RoundedCornerShape(10.dp),
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 0.dp),
                    ) {
                        Text(
                            tr("Guardar lugar"),
                            style = if (landscape) MaterialTheme.typography.labelMedium else MaterialTheme.typography.labelLarge,
                            maxLines = 1,
                        )
                    }
                    OutlinedButton(
                        onClick = { vm.openRoutePlanner(result) },
                        modifier = if (landscape) Modifier.height(36.dp) else Modifier.weight(1f).height(40.dp),
                        shape = RoundedCornerShape(10.dp),
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 0.dp),
                    ) {
                        Text(
                            tr("Ruta"),
                            style = if (landscape) MaterialTheme.typography.labelMedium else MaterialTheme.typography.labelLarge,
                            maxLines = 1,
                        )
                    }
                }
            } else if (selectedPoint != null) {
                val point = selectedPoint!!
                BottomInfoCard(
                    title = tr("Punto seleccionado"),
                    subtitle = String.format(java.util.Locale.US, "%.5f, %.5f", point.lat, point.lng),
                    landscape = landscape,
                ) {
                    Button(
                        onClick = { vm.openPlaceFormFromMap(point) },
                        modifier = if (landscape) Modifier.height(36.dp) else Modifier.weight(1f).height(40.dp),
                        shape = RoundedCornerShape(10.dp),
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 0.dp),
                    ) {
                        Text(
                            tr("Guardar aquí"),
                            style = if (landscape) MaterialTheme.typography.labelMedium else MaterialTheme.typography.labelLarge,
                            maxLines = 1,
                        )
                    }
                    OutlinedButton(
                        onClick = {
                            vm.openRoutePlanner(GeocodeResult("point", com.nortia.app.i18n.Strings.tr("Punto seleccionado"), null, point.lat, point.lng, null))
                        },
                        modifier = if (landscape) Modifier.height(36.dp) else Modifier.weight(1f).height(40.dp),
                        shape = RoundedCornerShape(10.dp),
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 0.dp),
                    ) {
                        Text(
                            tr("Ruta"),
                            style = if (landscape) MaterialTheme.typography.labelMedium else MaterialTheme.typography.labelLarge,
                            maxLines = 1,
                        )
                    }
                }
            }
        }

        // Atribución OSM visible
        Surface(
            modifier = Modifier
                .align(Alignment.BottomStart)
                .navigationBarsPadding()
                .padding(
                    start = 10.dp,
                    bottom = if (hasBottomCard) (if (landscape) 72.dp else 150.dp) else 10.dp,
                )
                .clickable { context.openExternal("https://www.openstreetmap.org/copyright") },
            shape = RoundedCornerShape(8.dp),
            color = MaterialTheme.colorScheme.surface.copy(alpha = 0.85f),
            contentColor = MaterialTheme.colorScheme.onSurfaceVariant,
        ) {
            Text(tr("© OpenStreetMap"),
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(horizontal = 6.dp, vertical = 3.dp),
            )
        }
        }
    }

    if (showPlacesSheet) {
        ModalBottomSheet(
            onDismissRequest = { showPlacesSheet = false },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            containerColor = MaterialTheme.colorScheme.surface,
        ) {
            PlacesNearbySheet(
                vm = vm,
                onClose = { showPlacesSheet = false },
            )
        }
    }

    if (showNotificationsSheet) {
        ModalBottomSheet(
            onDismissRequest = { showNotificationsSheet = false },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            containerColor = MaterialTheme.colorScheme.surface,
        ) {
            NotificationsSheet(vm)
        }
    }
}

private fun categoryName(
    categories: List<com.nortia.app.data.PoiCategory>,
    slug: String,
    language: String,
): String? =
    categories.firstOrNull { it.slug == slug }?.displayName(language == "en") ?: slug.replace('_', ' ')

@Composable
private fun BottomInfoCard(
    title: String,
    subtitle: String,
    landscape: Boolean,
    actions: @Composable RowScope.() -> Unit,
) {
    Surface(
        modifier = Modifier
            .widthIn(max = if (landscape) 620.dp else 520.dp)
            .fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.surface.copy(alpha = 0.97f),
        contentColor = MaterialTheme.colorScheme.onSurface,
        shadowElevation = 8.dp,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
    ) {
        if (landscape) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 7.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(Modifier.weight(1f)) {
                    Text(
                        title,
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    if (subtitle.isNotBlank()) {
                        Text(
                            subtitle,
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
                Spacer(Modifier.width(10.dp))
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    content = actions,
                )
            }
        } else {
            Column(Modifier.padding(12.dp)) {
                Text(
                    title,
                    fontWeight = FontWeight.SemiBold,
                    style = MaterialTheme.typography.titleMedium,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                if (subtitle.isNotBlank()) {
                    Text(
                        subtitle,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(top = 2.dp),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
                Spacer(Modifier.height(8.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    content = actions,
                )
            }
        }
    }
}

@Composable
private fun PlacesNearbySheet(
    vm: NortiaViewModel,
    onClose: () -> Unit,
) {
    val categories by vm.categories.collectAsState()
    val active by vm.activeCategories.collectAsState()
    val pois by vm.pois.collectAsState()
    val loading by vm.poiLoading.collectAsState()
    val error by vm.poiError.collectAsState()
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .navigationBarsPadding()
            .padding(horizontal = 16.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(tr("Lugares cerca"),
                style = MaterialTheme.typography.titleLarge,
                modifier = Modifier.weight(1f),
            )
            TextButton(onClick = onClose) { Text(tr("Cerrar")) }
        }
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(vertical = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            categories.forEach { category ->
                FilterChip(
                    selected = category.slug in active,
                    onClick = { vm.toggleCategory(category.slug) },
                    label = { Text(category.displayName(LocalAppLanguage.current == "en")) },
                )
            }
        }
        if (loading) {
            Row(
                modifier = Modifier.padding(vertical = 16.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp)
                Spacer(Modifier.width(10.dp))
                Text(tr("Buscando lugares cerca…"))
            }
        }
        error?.let {
            Text(
                it,
                color = MaterialTheme.colorScheme.error,
                modifier = Modifier.padding(vertical = 12.dp),
            )
        }
        if (!loading && error == null && pois.isEmpty()) {
            Text(tr("No encontramos lugares de estas categorías en esta zona."),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(vertical = 16.dp),
            )
        }
        LazyColumn(
            modifier = Modifier
                .fillMaxWidth()
                .height(360.dp),
            verticalArrangement = Arrangement.spacedBy(2.dp),
        ) {
            items(pois, key = { it.id }) { poi ->
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable {
                            vm.selectPoiFromList(poi)
                            vm.clearSearch()
                            onClose()
                        }
                        .padding(vertical = 9.dp),
                ) {
                    Text(poi.name, fontWeight = FontWeight.SemiBold)
                    Text(
                        listOfNotNull(categoryName(categories, poi.category, LocalAppLanguage.current), poi.address).joinToString(" · "),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                HorizontalDivider()
            }
        }
        Spacer(Modifier.height(12.dp))
    }
}

@Composable
private fun NotificationsSheet(vm: NortiaViewModel) {
    val items by vm.notifications.collectAsState()
    val loading by vm.notificationsLoading.collectAsState()
    val error by vm.notificationsError.collectAsState()
    val session by vm.session.collectAsState()
    val context = LocalContext.current
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .navigationBarsPadding()
            .padding(horizontal = 16.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(tr("Notificaciones"),
                style = MaterialTheme.typography.titleLarge,
                modifier = Modifier.weight(1f),
            )
            if (items.any { it.readAt == null }) {
                TextButton(onClick = { vm.markAllNotificationsRead() }) { Text(tr("Marcar todas")) }
            }
        }
        if (session == null) {
            Text(tr("Inicia sesión para ver tus notificaciones."),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(vertical = 16.dp),
            )
            return@Column
        }
        if (loading && items.isEmpty()) {
            Row(
                modifier = Modifier.padding(vertical = 16.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp)
                Spacer(Modifier.width(10.dp))
                Text(tr("Cargando avisos…"))
            }
        }
        error?.let {
            Text(it, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(vertical = 12.dp))
        }
        if (!loading && items.isEmpty()) {
            Text(tr("No tienes avisos por ahora."),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(vertical = 16.dp),
            )
        }
        LazyColumn(
            modifier = Modifier
                .fillMaxWidth()
                .height(380.dp),
        ) {
            items(items, key = { it.id }) { item ->
                NotificationRow(
                    item = item,
                    onClick = {
                        vm.markNotificationRead(item)
                        if (item.action == "update_android") {
                            vm.openUpdateDialog()
                        } else if (!vm.openSupportLink(item.linkUrl)) {
                            item.linkUrl?.takeIf { it.startsWith("http") }?.let { context.openExternal(it) }
                        }
                    },
                )
                HorizontalDivider()
            }
        }
        Spacer(Modifier.height(12.dp))
    }
}

@Composable
private fun NotificationRow(item: AppNotification, onClick: () -> Unit) {
    val language = LocalAppLanguage.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(vertical = 10.dp),
        verticalAlignment = Alignment.Top,
    ) {
        Box(
            modifier = Modifier
                .padding(top = 6.dp)
                .size(9.dp),
        ) {
            if (item.readAt == null) {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    shape = CircleShape,
                    color = Amber,
                    content = {},
                )
            }
        }
        Spacer(Modifier.width(10.dp))
        Column(Modifier.weight(1f)) {
            Text(
                item.localizedTitle(language),
                fontWeight = if (item.readAt == null) FontWeight.SemiBold else FontWeight.Normal,
                color = if (item.readAt == null) Paper else Silver,
            )
            Text(
                item.localizedBody(language),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}
