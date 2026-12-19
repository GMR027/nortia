package com.nortia.app.ui

import android.content.res.Configuration
import android.os.Bundle
import android.speech.tts.TextToSpeech
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.DrawerValue
import androidx.compose.material3.Icon
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalNavigationDrawer
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberDrawerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nortia.app.AppScreen
import com.nortia.app.R
import com.nortia.app.data.AppConfig
import com.nortia.app.NortiaViewModel
import com.nortia.app.data.GeoPoint
import com.nortia.app.data.JunctionSettings
import com.nortia.app.data.LocationHelper
import com.nortia.app.data.Maneuver2DEngine
import com.nortia.app.data.NavigationProgress
import com.nortia.app.data.buildNavigationRoute
import com.nortia.app.data.formatDistance
import com.nortia.app.data.formatDuration
import com.nortia.app.data.getNavigationProgress
import com.nortia.app.data.isOffRoute
import com.nortia.app.data.maneuverIconName
import com.nortia.app.data.navigationHeading
import com.nortia.app.data.shouldAnnounce
import com.nortia.app.i18n.AppLocale
import com.nortia.app.i18n.Strings
import com.nortia.app.map.MapController
import com.nortia.app.map.NortiaMapView
import com.nortia.app.service.NavigationForegroundService
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

internal fun maneuverArrow(type: Int?): String = when (maneuverIconName(type ?: 0)) {
    "right" -> "➜"
    "left" -> "⬅"
    "slight_right" -> "↗"
    "slight_left" -> "↖"
    "sharp_right" -> "⤷"
    "sharp_left" -> "⤶"
    "uturn" -> "↺"
    "roundabout" -> "↻"
    "destination" -> "⚑"
    else -> "↑"
}

private fun ttsLocale(id: String): Locale = when (id) {
    "en_US" -> Locale.US
    "es_ES" -> Locale("es", "ES")
    else -> Locale("es", "MX")
}

@Composable
fun NavigationScreen(vm: NortiaViewModel) {
    val context = LocalContext.current
    val routePlan by vm.route.collectAsState()
    val navRoute = remember(routePlan) { routePlan?.let { buildNavigationRoute(it) } }
    val junction by vm.junctionSettings.collectAsState()
    val voice by vm.voiceSettings.collectAsState()
    val mapStyle by vm.mapStyle.collectAsState()
    val colorProfiles by vm.mapColorProfiles.collectAsState()
    val activeColorProfileId by vm.activeMapColorProfileId.collectAsState()
    val muted by vm.voiceMuted.collectAsState()
    val reduceMotion by vm.a11yReduceMotion.collectAsState()
    val ttsEngineName by vm.ttsEngine.collectAsState()
    val marker by vm.markerSettings.collectAsState()
    val markerLocalFile by vm.markerLocalFile.collectAsState()
    val mapMarkerSize by vm.mapMarkerSize.collectAsState()

    val ttsReadyState = remember { mutableStateOf(false) }
    val tts = remember(ttsEngineName) {
        val listener = TextToSpeech.OnInitListener { status ->
            ttsReadyState.value = status == TextToSpeech.SUCCESS
        }
        try {
            if (ttsEngineName.isNullOrBlank()) TextToSpeech(context, listener)
            else TextToSpeech(context, listener, ttsEngineName)
        } catch (_: Exception) {
            TextToSpeech(context, listener)
        }
    }
    val ttsReady by ttsReadyState
    LaunchedEffect(voice.locale, voice.rate, ttsReady) {
        if (ttsReady) {
            try {
                tts.language = ttsLocale(voice.locale)
                tts.setSpeechRate(voice.rate)
                tts.setPitch(1f)
            } catch (_: Exception) {
            }
        }
    }
    DisposableEffect(tts) {
        onDispose {
            try {
                tts.stop()
                tts.shutdown()
            } catch (_: Exception) {
            }
        }
    }

    var controller by remember { mutableStateOf<MapController?>(null) }
    var currentPoint by remember { mutableStateOf(vm.userLocation.value) }
    var heading by remember { mutableStateOf<Double?>(null) }
    var accuracy by remember { mutableStateOf(10.0) }
    var progress by remember { mutableStateOf<NavigationProgress?>(null) }
    var arrivedAnnounced by remember { mutableStateOf(false) }
    var lastAnnouncedManeuver by remember { mutableStateOf<String?>(null) }
    var lastRecalcAt by remember { mutableStateOf(0L) }
    var recalculating by remember { mutableStateOf(false) }
    var manualManeuverVisible by remember { mutableStateOf(false) }
    var timedOutManeuverId by remember { mutableStateOf<String?>(null) }
    var maneuverMaximized by remember { mutableStateOf(false) }
    var maneuverMinimized by remember { mutableStateOf(false) }
    val drawerState = rememberDrawerState(DrawerValue.Closed)
    val scope = rememberCoroutineScope()

    val currentPlan = routePlan
    val currentlyActive = currentPlan != null && navRoute != null
    val latestNavRoute = rememberUpdatedState(navRoute)
    val latestVoice = rememberUpdatedState(voice)
    val latestTtsReady = rememberUpdatedState(ttsReady)
    var lastServiceUpdateAt = remember { 0L }

    DisposableEffect(currentlyActive) {
        if (currentlyActive) {
            NavigationForegroundService.start(
                context,
                Strings.tr("Navegación activa"),
                Strings.trf("Guiándote hacia {0}", currentPlan?.destination.orEmpty()),
            )
        }
        onDispose {
            NavigationForegroundService.stop(context)
        }
    }

    val latestTitle = rememberUpdatedState(
        progress?.let { p ->
            if (p.arrived) Strings.tr("Has llegado a tu destino")
            else p.nextManeuver?.instruction?.takeIf { it.isNotBlank() } ?: Strings.tr("Sigue la ruta")
        } ?: Strings.tr("Navegación activa"),
    )
    val latestSubtitle = rememberUpdatedState(
        progress?.let { p ->
            Strings.trf("Quedan {0} · {1}", formatDistance(p.remainingDistance), formatDuration(p.remainingTimeSeconds.toInt()))
        } ?: Strings.tr("Buscando tu ubicación…"),
    )
    LaunchedEffect(currentlyActive) {
        while (currentlyActive) {
            delay(5_000)
            NavigationForegroundService.update(
                context,
                latestTitle.value,
                latestSubtitle.value,
            )
        }
    }

    DisposableEffect(Unit) {
        val cancel = LocationHelper.startUpdates(context) { location ->
            val point = GeoPoint(location.latitude, location.longitude)
            val newHeading = if (location.hasBearing()) location.bearing.toDouble() else null
            val acc = location.accuracy.toDouble()
            currentPoint = point
            heading = newHeading
            accuracy = acc
            val route = latestNavRoute.value
            if (route != null) {
                val prog = getNavigationProgress(route, point, newHeading, acc)
                progress = prog
                val navHeading = navigationHeading(route, prog, newHeading, acc)
                controller?.setUserLocation(point, navHeading)
                controller?.followLocation(point, navHeading, tilt = false)

                if (isOffRoute(prog.distanceFromRoute, acc) && !recalculating &&
                    System.currentTimeMillis() - lastRecalcAt > 30_000L
                ) {
                    recalculating = true
                    lastRecalcAt = System.currentTimeMillis()
                    vm.recalculateRoute(point) { recalculating = false }
                }

                if (!muted && latestTtsReady.value) {
                    val next = prog.nextManeuver
                    if (next != null && shouldAnnounce(prog.distanceToNext, lastAnnouncedManeuver == next.id)) {
                        lastAnnouncedManeuver = next.id
                        val text = next.verbal.ifBlank { next.instruction }.ifBlank { Strings.tr("Continúa por la ruta.") }
                        try {
                            val params = Bundle().apply {
                                putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, latestVoice.value.volume)
                            }
                            tts.speak(text, TextToSpeech.QUEUE_FLUSH, params, next.id)
                        } catch (_: Exception) {
                        }
                    }
                    if (prog.arrived && !arrivedAnnounced) {
                        arrivedAnnounced = true
                        try {
                            tts.speak(Strings.tr("Has llegado a tu destino."), TextToSpeech.QUEUE_FLUSH, null, "arrived")
                        } catch (_: Exception) {
                        }
                    }
                }

                val now = System.currentTimeMillis()
                if (now - lastServiceUpdateAt > 5_000L) {
                    lastServiceUpdateAt = now
                    val title = if (prog.arrived) Strings.tr("Has llegado a tu destino")
                    else prog.nextManeuver?.instruction?.takeIf { it.isNotBlank() } ?: Strings.tr("Navegación activa")
                    val subtitle = Strings.trf("Quedan {0} · {1}", formatDistance(prog.remainingDistance), formatDuration(prog.remainingTimeSeconds.toInt()))
                    NavigationForegroundService.update(context, title, subtitle)
                }
            }
        }
        onDispose { cancel() }
    }

    val nav = navRoute

    LaunchedEffect(routePlan) {
        routePlan?.let { controller?.setRoute(it) }
    }

    LaunchedEffect(controller, marker, markerLocalFile, mapMarkerSize) {
        controller?.setMarkerSettings(marker, markerLocalFile, mapMarkerSize)
    }

    LaunchedEffect(mapStyle, colorProfiles, activeColorProfileId) {
        controller?.let { vm.applyMapStyle(it) }
    }

    BackHandler {
        if (drawerState.isOpen) {
            scope.launch { drawerState.close() }
        } else {
            vm.clearRoute()
            vm.go(AppScreen.Map)
        }
    }

    val plan = routePlan
    if (plan == null || nav == null) {
        Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
            Column(
                modifier = Modifier.fillMaxSize().padding(24.dp),
                verticalArrangement = Arrangement.Center,
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Text(tr("No hay una ruta activa."), style = MaterialTheme.typography.titleLarge)
                Spacer(Modifier.height(12.dp))
                Button(onClick = { vm.go(AppScreen.Map) }) { Text(tr("Volver al mapa")) }
            }
        }
        return
    }

    val configuration = LocalConfiguration.current
    val landscape = configuration.orientation == Configuration.ORIENTATION_LANDSCAPE ||
        configuration.screenWidthDp > configuration.screenHeightDp
    val prog = progress
    val next = prog?.nextManeuver
    val maneuverCandidate = Maneuver2DEngine.candidateFor(prog, junction)
    val maneuverGeometry = remember(maneuverCandidate?.id, navRoute) {
        if (maneuverCandidate != null && navRoute != null) {
            Maneuver2DEngine.buildGeometry(maneuverCandidate, navRoute)
        } else {
            null
        }
    }
    val maneuverVisible = junction.mode != "off" &&
        maneuverCandidate != null &&
        maneuverGeometry != null &&
        prog != null && !prog.arrived &&
        if (junction.trigger == "manual") manualManeuverVisible else timedOutManeuverId != maneuverCandidate.id
    val manualManeuverAvailable = junction.mode != "off" &&
        junction.trigger == "manual" &&
        maneuverCandidate != null &&
        !maneuverVisible &&
        prog != null && !prog.arrived
    val fullscreenVisible = maneuverVisible && when (junction.mode) {
        "fullscreen" -> !maneuverMinimized
        "split" -> maneuverMaximized
        else -> false
    }
    val splitVisible = maneuverVisible && !fullscreenVisible

    LaunchedEffect(maneuverCandidate?.id) {
        manualManeuverVisible = false
        timedOutManeuverId = null
    }
    LaunchedEffect(maneuverCandidate?.id, junction.mode) {
        maneuverMaximized = false
        maneuverMinimized = false
    }
    LaunchedEffect(maneuverVisible) {
        if (!maneuverVisible) {
            maneuverMaximized = false
            maneuverMinimized = false
        }
    }
    LaunchedEffect(maneuverVisible, maneuverCandidate?.id) {
        if (maneuverVisible && junction.duration != "until_passed") {
            delay(if (junction.duration == "3s") 3_000L else 5_000L)
            timedOutManeuverId = maneuverCandidate?.id
            manualManeuverVisible = false
        }
    }

    val openMenu: () -> Unit = { scope.launch { drawerState.open() } }
    val finishNavigation: () -> Unit = {
        vm.clearRoute()
        vm.go(AppScreen.Map)
    }

    val mapPane: @Composable (Modifier, Boolean) -> Unit = { paneModifier, bottomInset ->
        Box(paneModifier) {
            NortiaMapView(
                modifier = Modifier.fillMaxSize(),
                onReady = { created ->
                    controller = created
                    vm.applyMapStyle(created)
                    created.setMarkerSettings(marker, markerLocalFile, mapMarkerSize)
                    created.setRoute(plan)
                    created.setTilt(false)
                    created.map.uiSettings.setTiltGesturesEnabled(false)
                    currentPoint?.let { created.setUserLocation(it, progress?.heading ?: heading) }
                },
                onRelease = { created ->
                    if (controller === created) controller = null
                },
            )

            val capsuleMaxWidth = if (landscape) 330.dp else 270.dp

            Column(
                modifier = Modifier
                    .align(Alignment.TopStart)
                    .fillMaxWidth()
                    .statusBarsPadding()
                    .padding(horizontal = 8.dp, vertical = 6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.Top,
                ) {
                    Box(Modifier.weight(1f)) {
                        NavigationInstructionCapsule(
                            next = next,
                            prog = prog,
                            destination = plan.destination,
                            maxWidth = capsuleMaxWidth,
                        )
                    }
                    Spacer(Modifier.width(8.dp))
                    NavigationMenuButton(
                        hasBadge = manualManeuverAvailable,
                        onClick = openMenu,
                    )
                }
                if (prog != null && isOffRoute(prog.distanceFromRoute, accuracy)) {
                    NavigationOffRouteChip(
                        recalculating = recalculating,
                        modifier = Modifier.widthIn(max = capsuleMaxWidth),
                    )
                }
            }

            Box(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth()
                    .then(if (bottomInset) Modifier.navigationBarsPadding() else Modifier)
                    .padding(horizontal = 8.dp, vertical = 6.dp),
            ) {
                NavigationStatusCapsule(
                    prog = prog,
                    modifier = Modifier
                        .align(Alignment.CenterStart)
                        .widthIn(max = if (landscape) 260.dp else 240.dp),
                )
                NavigationStopButton(
                    onClick = finishNavigation,
                    modifier = Modifier.align(Alignment.CenterEnd),
                )
            }
        }
    }

    ModalNavigationDrawer(
        drawerState = drawerState,
        gesturesEnabled = drawerState.isOpen,
        drawerContent = {
            NavigationDrawerContent(
                destination = plan.destination,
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
                manualAvailable = manualManeuverAvailable,
                onShowManual = {
                    manualManeuverVisible = true
                    scope.launch { drawerState.close() }
                },
                onFinish = {
                    scope.launch { drawerState.close() }
                    finishNavigation()
                },
                onClose = { scope.launch { drawerState.close() } },
            )
        },
    ) {
        Box(Modifier.fillMaxSize()) {
            if (splitVisible) {
                if (landscape) {
                    Row(Modifier.fillMaxSize()) {
                        mapPane(Modifier.weight(0.60f).fillMaxHeight(), true)
                        Surface(
                            modifier = Modifier.weight(0.40f).fillMaxHeight(),
                            color = MaterialTheme.colorScheme.background,
                        ) {
                            Maneuver2DPanel(
                                candidate = maneuverCandidate!!,
                                geometry = maneuverGeometry!!,
                                arrow = maneuverArrow(next?.type),
                                progress = prog,
                                distanceLimitM = junction.distanceM,
                                marker = marker,
                                markerLocalFile = markerLocalFile,
                                reduceMotion = reduceMotion,
                                topInset = true,
                                bottomInset = true,
                                onExpand = {
                                    maneuverMaximized = true
                                    maneuverMinimized = false
                                },
                                modifier = Modifier.fillMaxSize(),
                            )
                        }
                    }
                } else {
                    Column(Modifier.fillMaxSize()) {
                        mapPane(Modifier.weight(0.60f).fillMaxWidth(), false)
                        Surface(
                            modifier = Modifier.weight(0.40f).fillMaxWidth(),
                            color = MaterialTheme.colorScheme.background,
                        ) {
                            Maneuver2DPanel(
                                candidate = maneuverCandidate!!,
                                geometry = maneuverGeometry!!,
                                arrow = maneuverArrow(next?.type),
                                progress = prog,
                                distanceLimitM = junction.distanceM,
                                marker = marker,
                                markerLocalFile = markerLocalFile,
                                reduceMotion = reduceMotion,
                                topInset = false,
                                bottomInset = true,
                                onExpand = {
                                    maneuverMaximized = true
                                    maneuverMinimized = false
                                },
                                modifier = Modifier.fillMaxSize(),
                            )
                        }
                    }
                }
            } else {
                mapPane(Modifier.fillMaxSize(), true)
            }

            if (fullscreenVisible) {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = MaterialTheme.colorScheme.background,
                ) {
                    Maneuver2DPanel(
                        candidate = maneuverCandidate!!,
                        geometry = maneuverGeometry!!,
                        arrow = maneuverArrow(next?.type),
                        progress = prog,
                        distanceLimitM = junction.distanceM,
                        marker = marker,
                        markerLocalFile = markerLocalFile,
                        reduceMotion = reduceMotion,
                        topInset = true,
                        bottomInset = true,
                        onOpenMenu = openMenu,
                        onStop = finishNavigation,
                        onMinimize = {
                            maneuverMinimized = true
                            maneuverMaximized = false
                        },
                        modifier = Modifier.fillMaxSize(),
                    )
                }
            }
        }
    }
}

private fun maneuverKindLabel(kind: com.nortia.app.data.Maneuver2DKind): String = when (kind) {
    com.nortia.app.data.Maneuver2DKind.ROUNDABOUT -> "Glorieta"
    com.nortia.app.data.Maneuver2DKind.LANES -> "Carriles"
    com.nortia.app.data.Maneuver2DKind.TURN -> "Maniobra"
    com.nortia.app.data.Maneuver2DKind.TUNNEL -> "Túnel"
    com.nortia.app.data.Maneuver2DKind.BRIDGE -> "Puente"
}

@Composable
private fun Maneuver2DPanel(
    candidate: com.nortia.app.data.Maneuver2DCandidate,
    geometry: com.nortia.app.data.Maneuver2DGeometry,
    arrow: String,
    progress: NavigationProgress?,
    distanceLimitM: Int,
    marker: com.nortia.app.data.MarkerSettings,
    markerLocalFile: String?,
    reduceMotion: Boolean,
    topInset: Boolean,
    bottomInset: Boolean,
    onOpenMenu: (() -> Unit)? = null,
    onStop: (() -> Unit)? = null,
    onExpand: (() -> Unit)? = null,
    onMinimize: (() -> Unit)? = null,
    modifier: Modifier = Modifier,
) {
    Surface(
        modifier = modifier,
        color = MaterialTheme.colorScheme.background,
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .then(if (topInset) Modifier.statusBarsPadding() else Modifier)
                .then(if (bottomInset) Modifier.navigationBarsPadding() else Modifier),
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(start = 10.dp, end = 10.dp, top = 6.dp, bottom = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Surface(
                    modifier = Modifier.size(32.dp),
                    shape = RoundedCornerShape(9.dp),
                    color = MaterialTheme.colorScheme.primary.copy(alpha = 0.18f),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.45f)),
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Text(
                            arrow,
                            color = MaterialTheme.colorScheme.primary,
                            fontSize = 18.sp,
                            fontWeight = FontWeight.Bold,
                        )
                    }
                }
                Spacer(Modifier.width(8.dp))
                Column(Modifier.weight(1f)) {
                    Text(
                        tr("Vista de maniobra").uppercase(),
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.primary,
                        fontWeight = FontWeight.SemiBold,
                    )
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            tr(maneuverKindLabel(candidate.kind)),
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 1,
                        )
                        Spacer(Modifier.width(6.dp))
                        Surface(
                            shape = RoundedCornerShape(50),
                            color = MaterialTheme.colorScheme.primary,
                            contentColor = MaterialTheme.colorScheme.onPrimary,
                        ) {
                            Text(
                                trf("En {0}", formatDistance(candidate.distanceMeters)),
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 1.dp),
                            )
                        }
                    }
                    if (candidate.instruction.isNotBlank()) {
                        Text(
                            candidate.instruction,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
                if (onStop != null) {
                    Spacer(Modifier.width(6.dp))
                    NavigationStopButton(onClick = onStop)
                }
                if (onMinimize != null) {
                    Spacer(Modifier.width(6.dp))
                    NavigationExpandButton(expand = false, onClick = onMinimize)
                }
                if (onExpand != null) {
                    Spacer(Modifier.width(6.dp))
                    NavigationExpandButton(expand = true, onClick = onExpand)
                }
                if (onOpenMenu != null) {
                    Spacer(Modifier.width(6.dp))
                    NavigationMenuButton(hasBadge = false, onClick = onOpenMenu)
                }
            }
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f)
                    .padding(start = 8.dp, end = 8.dp, bottom = 8.dp)
                    .clip(RoundedCornerShape(10.dp)),
            ) {
                Maneuver2DView(
                    candidate = candidate,
                    geometry = geometry,
                    vehicleDistance = progress?.distanceAlong,
                    progressFraction = Maneuver2DEngine.progressFraction(candidate.distanceMeters, distanceLimitM),
                    marker = marker,
                    markerLocalFile = markerLocalFile,
                    modifier = Modifier.fillMaxSize(),
                    reduceMotion = reduceMotion,
                )
            }
        }
    }
}
