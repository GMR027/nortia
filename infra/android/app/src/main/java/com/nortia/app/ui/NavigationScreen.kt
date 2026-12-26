package com.nortia.app.ui

import android.content.res.Configuration
import android.os.Bundle
import android.os.SystemClock
import android.speech.tts.TextToSpeech
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.DrawerValue
import androidx.compose.material3.Icon
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalNavigationDrawer
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDrawerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.layout
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nortia.app.AppScreen
import com.nortia.app.R
import com.nortia.app.data.ApiClient
import com.nortia.app.data.AppConfig
import com.nortia.app.NortiaViewModel
import com.nortia.app.clearRoute
import com.nortia.app.go
import com.nortia.app.onNavigationLocation
import com.nortia.app.recalculateRoute
import com.nortia.app.setJunctionDistance
import com.nortia.app.setJunctionDuration
import com.nortia.app.setJunctionMode
import com.nortia.app.setJunctionTrigger
import com.nortia.app.setMapColorProfile
import com.nortia.app.setMapStyle
import com.nortia.app.setVoiceMuted
import com.nortia.app.data.GeoPoint
import com.nortia.app.data.JunctionSettings
import com.nortia.app.data.LocationHelper
import com.nortia.app.data.Maneuver2DCandidate
import com.nortia.app.data.Maneuver2DEngine
import com.nortia.app.data.Maneuver2DGeometry
import com.nortia.app.data.ManeuverStage
import com.nortia.app.data.MarkerAssets
import com.nortia.app.data.MarkerSettings
import com.nortia.app.data.MarkerSizing
import com.nortia.app.data.NAVIGATION_BASE_ZOOM
import com.nortia.app.data.NavigationManeuver
import com.nortia.app.data.NavigationMotion
import com.nortia.app.data.NavigationProgress
import com.nortia.app.data.SpeedLimitSpan
import com.nortia.app.data.SpeedLimits
import com.nortia.app.data.VoiceStage
import com.nortia.app.data.buildNavigationRoute
import com.nortia.app.data.formatDistance
import com.nortia.app.data.formatDuration
import com.nortia.app.data.getNavigationProgress
import com.nortia.app.data.isOffRoute
import com.nortia.app.data.maneuverIconName
import com.nortia.app.data.routeBearingAround
import com.nortia.app.data.remainingStops
import com.nortia.app.data.smoothSpeed
import com.nortia.app.data.voicePrompt
import com.nortia.app.data.voiceStage
import com.nortia.app.data.NavigationRoute
import com.nortia.app.i18n.AppLocale
import com.nortia.app.i18n.Strings
import com.nortia.app.map.MapController
import com.nortia.app.map.NortiaMapView
import com.nortia.app.service.NavigationForegroundService
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.maplibre.android.camera.CameraPosition
import org.maplibre.android.geometry.LatLng
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.roundToInt

private const val STALE_SPEED_MS = 8_000L

/** Una misma maniobra en otra ruta se vuelve a anunciar. */
private fun maneuverKey(route: NavigationRoute, maneuver: NavigationManeuver): String =
    "${System.identityHashCode(route)}:${maneuver.id}"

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

private fun speak(tts: TextToSpeech, text: String, volume: Float, id: String) {
    try {
        val params = Bundle().apply { putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, volume) }
        tts.speak(text, TextToSpeech.QUEUE_FLUSH, params, id)
    } catch (_: Exception) {
    }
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
    var arrived by remember { mutableStateOf(false) }
    var locationAvailable by remember { mutableStateOf(true) }
    var showExitConfirm by remember { mutableStateOf(false) }
    // Último aviso de cada maniobra: no se repite ni se vuelve a uno anterior.
    val announced = remember { HashMap<String, VoiceStage>() }
    val voiceSpeed = remember { arrayOfNulls<Double>(1) }
    // Último avance sobre la ruta actual: evita saltar de tramo en cruces y vueltas.
    val lastMatch = remember { arrayOfNulls<Pair<NavigationRoute, Double>>(1) }
    var lastRecalcAt by remember { mutableStateOf(0L) }
    var recalculating by remember { mutableStateOf(false) }
    var manualManeuverVisible by remember { mutableStateOf(false) }
    var timedOutManeuverId by remember { mutableStateOf<String?>(null) }
    var maneuverMaximized by remember { mutableStateOf(false) }
    var maneuverMinimized by remember { mutableStateOf(false) }
    val motion = remember { NavigationMotion() }
    var vehiclePose by remember { mutableStateOf<VehiclePose?>(null) }
    var speedMps by remember { mutableStateOf<Double?>(null) }
    var fixCount by remember { mutableIntStateOf(0) }
    var shownDistance by remember { mutableStateOf<Double?>(null) }
    var cameraPausedUntilMs by remember { mutableLongStateOf(0L) }
    var mapSize by remember { mutableStateOf(IntSize.Zero) }
    val drawerState = rememberDrawerState(DrawerValue.Closed)
    val scope = rememberCoroutineScope()

    val currentPlan = routePlan
    val currentlyActive = currentPlan != null && navRoute != null
    val latestNavRoute = rememberUpdatedState(navRoute)
    val latestPlan = rememberUpdatedState(currentPlan)
    val latestVoice = rememberUpdatedState(voice)
    val latestMuted = rememberUpdatedState(muted)
    val latestTts = rememberUpdatedState(tts)
    val latestTtsReady = rememberUpdatedState(ttsReady)
    var lastServiceUpdateAt = remember { 0L }

    // Al llegar se sueltan el GPS, el servicio y la pantalla encendida.
    val guiding = currentlyActive && !arrived
    val view = LocalView.current
    DisposableEffect(guiding) {
        view.keepScreenOn = guiding
        onDispose { view.keepScreenOn = false }
    }

    DisposableEffect(guiding) {
        if (guiding) {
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

    // Sin lecturas nuevas del GPS la velocidad deja de ser cierta.
    LaunchedEffect(fixCount) {
        delay(STALE_SPEED_MS)
        speedMps = null
    }

    val motorized = currentPlan?.mode == "car" || currentPlan?.mode == "truck"
    val speedLimits by produceState(emptyList<SpeedLimitSpan>(), navRoute, currentPlan) {
        value = emptyList()
        val target = navRoute
        val source = currentPlan
        if (motorized && target != null && source != null) {
            value = SpeedLimits.spans(target, ApiClient.speedLimits(source))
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
    LaunchedEffect(guiding) {
        while (guiding) {
            delay(5_000)
            NavigationForegroundService.update(
                context,
                latestTitle.value,
                latestSubtitle.value,
            )
        }
    }

    DisposableEffect(arrived) {
        val cancel = if (arrived) ({}) else LocationHelper.startUpdates(
            context,
            onAvailability = { locationAvailable = it },
        ) { location ->
            val point = GeoPoint(location.latitude, location.longitude)
            val newHeading = if (location.hasBearing()) location.bearing.toDouble() else null
            val acc = location.accuracy.toDouble()
            currentPoint = point
            heading = newHeading
            accuracy = acc
            speedMps = if (location.hasSpeed()) location.speed.toDouble() else null
            fixCount++
            voiceSpeed[0] = smoothSpeed(voiceSpeed[0], speedMps)
            vm.onNavigationLocation(point, newHeading)
            val route = latestNavRoute.value
            if (route != null) {
                val previousAlong = lastMatch[0]?.takeIf { it.first === route }?.second
                val prog = getNavigationProgress(route, point, newHeading, acc, previousAlong)
                lastMatch[0] = route to prog.distanceAlong
                progress = prog
                val ageMs = SystemClock.elapsedRealtime() - location.elapsedRealtimeNanos / 1_000_000L
                // Una lectura vieja sirve para dibujar, no para decidir ni hablar.
                val fresh = ageMs <= STALE_FIX_MS
                motion.onFix(
                    route = route,
                    progress = prog,
                    point = point,
                    heading = newHeading,
                    // La última ubicación conocida puede ser vieja: no sirve para estimar avance.
                    speedMps = if (ageMs > STALE_FIX_MS) 0.0 else if (location.hasSpeed()) location.speed.toDouble() else null,
                    accuracy = acc,
                    fixTimeMs = SystemClock.uptimeMillis() - ageMs.coerceIn(0L, MAX_FIX_LATENCY_MS),
                )

                if (fresh && !prog.arrived && isOffRoute(prog.distanceFromRoute, acc) && !recalculating &&
                    System.currentTimeMillis() - lastRecalcAt > 30_000L
                ) {
                    recalculating = true
                    lastRecalcAt = System.currentTimeMillis()
                    val stops = remainingStops(route, latestPlan.value?.via.orEmpty(), prog.distanceAlong)
                    vm.recalculateRoute(point, stops) { recalculating = false }
                }

                if (fresh && !latestMuted.value && latestTtsReady.value) {
                    val next = prog.nextManeuver
                    val stage = voiceStage(prog.distanceToNext, voiceSpeed[0])
                    if (prog.arrived) {
                        if (!arrivedAnnounced) {
                            arrivedAnnounced = true
                            speak(latestTts.value, Strings.tr("Has llegado a tu destino."), latestVoice.value.volume, "arrived")
                        }
                    } else if (next != null && stage != null &&
                        !isOffRoute(prog.distanceFromRoute, acc) &&
                        announced[maneuverKey(route, next)].let { it == null || stage > it }
                    ) {
                        announced[maneuverKey(route, next)] = stage
                        val text = next.verbal.ifBlank { next.instruction }.ifBlank { Strings.tr("Continúa por la ruta.") }
                        speak(latestTts.value, voicePrompt(prog.distanceToNext, text, stage), latestVoice.value.volume, next.id)
                    }
                }
                if (fresh && prog.arrived) arrived = true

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
        } else if (guiding) {
            showExitConfirm = true
        } else {
            vm.clearRoute()
            vm.go(AppScreen.Map)
        }
    }

    if (showExitConfirm) {
        AlertDialog(
            onDismissRequest = { showExitConfirm = false },
            title = { Text(tr("¿Terminar la navegación?")) },
            text = { Text(tr("Se cerrará la ruta actual.")) },
            confirmButton = {
                TextButton(onClick = {
                    showExitConfirm = false
                    vm.clearRoute()
                    vm.go(AppScreen.Map)
                }) { Text(tr("Terminar")) }
            },
            dismissButton = {
                TextButton(onClick = { showExitConfirm = false }) { Text(tr("Seguir navegando")) }
            },
        )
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
    val leadMeters = junction.distanceM.toDouble()
    val reachedStage = remember(maneuverCandidate?.id, navRoute) { arrayOfNulls<ManeuverStage>(1) }
    val maneuverStage = maneuverCandidate?.let {
        Maneuver2DEngine.stageFor(it.distanceMeters, leadMeters, reachedStage[0])
    }
    reachedStage[0] = maneuverStage
    val maneuverGeometry = remember(maneuverCandidate?.id, navRoute, maneuverStage, leadMeters) {
        if (maneuverCandidate != null && navRoute != null && maneuverStage != null) {
            Maneuver2DEngine.buildGeometry(maneuverCandidate, navRoute, maneuverStage, leadMeters)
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

    // El panel se desliza sobre un mapa que nunca cambia de tamaño ni se recrea;
    // la cámara compensa el espacio cubierto en cada cuadro.
    val panelReveal = animateFloatAsState(
        targetValue = if (splitVisible) 1f else 0f,
        animationSpec = tween(if (reduceMotion) 0 else PANEL_ANIMATION_MS, easing = FastOutSlowInEasing),
        label = "maneuver-panel",
    )
    // Al pasar la maniobra ya no hay candidata: se conserva la última mientras sale el panel.
    val lastPanel = remember { arrayOfNulls<ManeuverPanelContent>(1) }
    if (maneuverVisible) {
        lastPanel[0] = ManeuverPanelContent(maneuverCandidate, maneuverGeometry, maneuverArrow(next?.type))
    }
    val panelContent = lastPanel[0]

    // Misma regla que el mapa: el perfil de color activo manda sobre el estilo.
    val maneuverNight = remember(mapStyle, colorProfiles, activeColorProfileId) {
        (vm.profileById(activeColorProfileId)?.let(vm::baseAssetForProfile) ?: mapStyle) == "dark"
    }
    val snapshots = remember { ManeuverSnapshots(context, scope) }
    val density = LocalDensity.current.density

    // Prepara la siguiente captura: la primera etapa antes de abrir la vista y,
    // con la vista abierta, el acercamiento que viene después.
    val prefetchEnabled = junction.mode != "off" && junction.trigger != "manual" && prog != null && !prog.arrived
    val upcoming = when {
        !prefetchEnabled -> null
        maneuverCandidate != null && maneuverStage != null ->
            Maneuver2DEngine.nextStage(maneuverStage)?.let { maneuverCandidate to it }
        else -> {
            val lead = Maneuver2DEngine.prefetchLeadMeters(speedMps)
            Maneuver2DEngine.candidateFor(prog, junction.copy(distanceM = (leadMeters + lead).roundToInt()))
                ?.let { it to Maneuver2DEngine.stageFor(leadMeters, leadMeters) }
        }
    }
    val frameKey = { candidate: Maneuver2DCandidate, fullscreen: Boolean ->
        "$landscape:$fullscreen:${candidate.lanes.size > 1}"
    }
    val upcomingFullscreen = if (maneuverCandidate != null) fullscreenVisible else junction.mode == "fullscreen"
    LaunchedEffect(
        upcoming?.first?.id, upcoming?.second, navRoute, leadMeters, maneuverNight, landscape, upcomingFullscreen,
    ) {
        val (candidate, stage) = upcoming ?: return@LaunchedEffect
        val route = navRoute ?: return@LaunchedEffect
        // Deja pasar antes la captura que ya hace falta en pantalla.
        delay(150L)
        val geometry = Maneuver2DEngine.buildGeometry(candidate, route, stage, leadMeters) ?: return@LaunchedEffect
        val frame = snapshots.frame(frameKey(candidate, upcomingFullscreen))
            ?: estimatedManeuverFrame(
                mapSize, density, landscape, upcomingFullscreen, lanes = candidate.lanes.size > 1,
            )
            ?: return@LaunchedEffect
        snapshots.load(ManeuverSnapshotRequest(geometry, maneuverNight, frame))
    }

    LaunchedEffect(controller, reduceMotion, landscape) {
        val target = controller ?: return@LaunchedEffect
        var started = false
        var paused = false
        var lastCamera: List<Double>? = null
        while (true) {
            withFrameNanos { frameNs ->
                val nowMs = frameNs / 1_000_000L
                val size = mapSize
                if (size.width <= 0 || size.height <= 0) return@withFrameNanos
                if (paused && nowMs >= cameraPausedUntilMs) {
                    paused = false
                    val camera = target.map.cameraPosition
                    camera.target?.let {
                        motion.resumeCameraFrom(GeoPoint(it.latitude, it.longitude), camera.bearing, camera.zoom)
                    }
                } else if (nowMs < cameraPausedUntilMs) {
                    paused = true
                }
                val frame = motion.frame(nowMs, reduceMotion) ?: return@withFrameNanos
                if (!started) {
                    started = true
                    // Desde aquí el vehículo se dibuja encima del mapa, no como capa.
                    target.setUserLocation(null)
                }
                shownDistance = frame.distanceAlong

                val covered = panelReveal.value * PANEL_FRACTION
                val bottom = if (landscape) 0.0 else (size.height * covered).toDouble()
                val right = if (landscape) (size.width * covered).toDouble() else 0.0
                val top = (size.height - bottom) * CAMERA_TOP_FRACTION
                val camera = listOf(
                    frame.cameraTarget.lat, frame.cameraTarget.lng,
                    frame.cameraBearing, frame.zoom, top, right, bottom,
                )
                if (!paused && camera != lastCamera) {
                    lastCamera = camera
                    target.setNavigationCamera(frame, top = top, right = right, bottom = bottom)
                }
                if (paused) lastCamera = null
                val screen = target.map.projection.toScreenLocation(LatLng(frame.vehicle.lat, frame.vehicle.lng))
                vehiclePose = VehiclePose(
                    x = screen.x,
                    y = screen.y,
                    rotation = (frame.vehicleBearing - target.map.cameraPosition.bearing).toFloat(),
                )
            }
        }
    }

    val initialCamera = remember {
        val start = currentPoint ?: plan.coordinates.first()
        CameraPosition.Builder()
            .target(LatLng(start.lat, start.lng))
            .zoom(NAVIGATION_BASE_ZOOM)
            .bearing(routeBearingAround(nav, 0.0, 0.0, 20.0) ?: 0.0)
            .build()
    }

    val mapLayer: @Composable () -> Unit = {
        Box(
            Modifier
                .fillMaxSize()
                .onSizeChanged { mapSize = it }
                .pointerInput(Unit) {
                    // Mover o ampliar el mapa con los dedos pausa el seguimiento un momento.
                    awaitEachGesture {
                        val down = awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial)
                        do {
                            val event = awaitPointerEvent(PointerEventPass.Initial)
                            val dragged = event.changes.any {
                                (it.position - down.position).getDistance() > viewConfiguration.touchSlop
                            }
                            if (dragged || event.changes.size > 1) {
                                cameraPausedUntilMs = SystemClock.uptimeMillis() + CAMERA_PAUSE_MS
                            }
                        } while (event.changes.any { it.pressed })
                    }
                },
        ) {
            NortiaMapView(
                modifier = Modifier.fillMaxSize(),
                initialCamera = initialCamera,
                onReady = { created ->
                    controller = created
                    vm.applyMapStyle(created)
                    created.setMarkerSettings(marker, markerLocalFile, mapMarkerSize)
                    created.setRoute(plan)
                    created.map.uiSettings.setTiltGesturesEnabled(false)
                    currentPoint?.let { created.setUserLocation(it, progress?.heading ?: heading) }
                },
                onRelease = { created ->
                    if (controller === created) controller = null
                },
            )
            NavigationVehicleOverlay(
                pose = { vehiclePose },
                marker = marker,
                markerLocalFile = markerLocalFile,
                modifier = Modifier.fillMaxSize(),
            )
        }
    }

    val navigationBars = WindowInsets.navigationBars
    val chromeLayer: @Composable () -> Unit = {
        Box(
            Modifier
                .fillMaxSize()
                .layout { measurable, constraints ->
                    // Solo se vuelve a medir (no a componer) mientras el panel se mueve.
                    val covered = panelReveal.value * PANEL_FRACTION
                    val panelRight = if (landscape) (constraints.maxWidth * covered).roundToInt() else 0
                    val panelBottom = if (landscape) 0 else (constraints.maxHeight * covered).roundToInt()
                    val left = navigationBars.getLeft(this, layoutDirection)
                    val right = maxOf(panelRight, navigationBars.getRight(this, layoutDirection))
                    val bottom = maxOf(panelBottom, navigationBars.getBottom(this))
                    val placeable = measurable.measure(
                        Constraints.fixed(
                            (constraints.maxWidth - left - right).coerceAtLeast(0),
                            (constraints.maxHeight - bottom).coerceAtLeast(0),
                        ),
                    )
                    layout(constraints.maxWidth, constraints.maxHeight) { placeable.place(left, 0) }
                },
        ) {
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
                if (!locationAvailable) {
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = MaterialTheme.colorScheme.errorContainer,
                        contentColor = MaterialTheme.colorScheme.onErrorContainer,
                    ) {
                        Text(
                            tr("La ubicación está apagada. Enciéndela para seguir la ruta."),
                            style = MaterialTheme.typography.bodySmall,
                            modifier = Modifier
                                .widthIn(max = capsuleMaxWidth)
                                .padding(horizontal = 12.dp, vertical = 8.dp),
                        )
                    }
                }
                if (prog != null && !arrived && isOffRoute(prog.distanceFromRoute, accuracy)) {
                    NavigationOffRouteChip(
                        recalculating = recalculating,
                        modifier = Modifier.widthIn(max = capsuleMaxWidth),
                    )
                }
            }

            Column(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth()
                    .padding(horizontal = 8.dp, vertical = 6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                if (motorized && prog != null && !arrived) {
                    SpeedIndicator(
                        speedMps = speedMps,
                        limitKmh = if (isOffRoute(prog.distanceFromRoute, accuracy)) null
                        else SpeedLimits.at(speedLimits, prog.distanceAlong),
                    )
                }
                Box(Modifier.fillMaxWidth()) {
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
            mapLayer()

            val panelOnScreen by remember { derivedStateOf { panelReveal.value > 0f } }
            if ((splitVisible || panelOnScreen) && panelContent != null) {
                Surface(
                    modifier = Modifier
                        .align(if (landscape) Alignment.CenterEnd else Alignment.BottomCenter)
                        .then(
                            if (landscape) Modifier.fillMaxHeight().fillMaxWidth(PANEL_FRACTION)
                            else Modifier.fillMaxWidth().fillMaxHeight(PANEL_FRACTION),
                        )
                        .graphicsLayer {
                            val hidden = 1f - panelReveal.value
                            if (landscape) translationX = size.width * hidden
                            else translationY = size.height * hidden
                        },
                    color = MaterialTheme.colorScheme.background,
                ) {
                    Maneuver2DPanel(
                        candidate = panelContent.candidate,
                        geometry = panelContent.geometry,
                        arrow = panelContent.arrow,
                        vehicleDistance = { shownDistance ?: progress?.distanceAlong },
                        distanceLimitM = junction.distanceM,
                        marker = marker,
                        markerLocalFile = markerLocalFile,
                        snapshots = snapshots,
                        night = maneuverNight,
                        onFrameMeasured = {
                            // A media animación el panel ya tiene su tamaño final.
                            snapshots.rememberFrame(frameKey(panelContent.candidate, false), it)
                        },
                        reduceMotion = reduceMotion,
                        topInset = landscape,
                        bottomInset = true,
                        onExpand = {
                            maneuverMaximized = true
                            maneuverMinimized = false
                        },
                        modifier = Modifier.fillMaxSize(),
                    )
                }
            }

            chromeLayer()

            AnimatedVisibility(
                visible = fullscreenVisible,
                enter = fadeIn(tween(if (reduceMotion) 0 else 220)),
                exit = fadeOut(tween(if (reduceMotion) 0 else 220)),
            ) {
                if (panelContent != null) {
                    Maneuver2DPanel(
                        candidate = panelContent.candidate,
                        geometry = panelContent.geometry,
                        arrow = panelContent.arrow,
                        vehicleDistance = { shownDistance ?: progress?.distanceAlong },
                        distanceLimitM = junction.distanceM,
                        marker = marker,
                        markerLocalFile = markerLocalFile,
                        snapshots = snapshots,
                        night = maneuverNight,
                        onFrameMeasured = {
                            snapshots.rememberFrame(frameKey(panelContent.candidate, true), it)
                        },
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

/**
 * Tamaño aproximado de la escena antes de abrirla por primera vez. Si no acierta,
 * la captura al menos deja descargadas las teselas.
 */
private fun estimatedManeuverFrame(
    map: IntSize,
    density: Float,
    landscape: Boolean,
    fullscreen: Boolean,
    lanes: Boolean,
): IntSize? {
    if (map.width <= 0 || map.height <= 0) return null
    val width = if (landscape && !fullscreen) map.width * PANEL_FRACTION else map.width.toFloat()
    val height = if (landscape || fullscreen) map.height.toFloat() else map.height * PANEL_FRACTION
    val header = 62f + 8f + (if (lanes) LANE_STRIP_DP else 0f) + (if (landscape || fullscreen) 24f else 0f)
    return IntSize(
        (width - 16f * density).roundToInt().coerceAtLeast(1),
        (height - header * density).roundToInt().coerceAtLeast(1),
    )
}

private const val LANE_STRIP_DP = 44f
private const val PANEL_FRACTION = 0.40f
private const val PANEL_ANIMATION_MS = 320
/** Margen superior de la cámara: deja el vehículo al 68 % de la altura visible. */
private const val CAMERA_TOP_FRACTION = 0.36
private const val CAMERA_PAUSE_MS = 6_000L
private const val STALE_FIX_MS = 10_000L
private const val MAX_FIX_LATENCY_MS = 800L

private data class ManeuverPanelContent(
    val candidate: Maneuver2DCandidate,
    val geometry: Maneuver2DGeometry,
    val arrow: String,
)

/** Posición del vehículo en píxeles de pantalla y giro respecto a la cámara. */
private data class VehiclePose(val x: Float, val y: Float, val rotation: Float)

/**
 * Marcador del vehículo sobre el mapa, con el mismo aspecto y tamaño que la capa
 * del mapa principal. Como capa GeoJSON se actualizaría con retraso respecto a
 * la cámara y temblaría al moverse en cada cuadro.
 */
@Composable
private fun NavigationVehicleOverlay(
    pose: () -> VehiclePose?,
    marker: MarkerSettings,
    markerLocalFile: String?,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val bitmap = remember(marker.preset, markerLocalFile) {
        MarkerAssets.loadBitmap(context, marker.preset, markerLocalFile)?.asImageBitmap()
    }
    Canvas(modifier) {
        val current = pose() ?: return@Canvas
        val center = Offset(current.x, current.y)
        drawCircle(Color.White, radius = 8.dp.toPx(), center = center)
        drawCircle(Color(0xFF9CC4FF), radius = 5.dp.toPx(), center = center)
        val image = bitmap ?: return@Canvas
        val iconScale = MarkerSizing.vehicleMarkerIconSize(marker.scale)
        val width = image.width * iconScale
        val height = image.height * iconScale
        val anchorY = when (marker.anchor) {
            "top" -> 0f
            "bottom" -> -height
            else -> -height / 2f
        }
        withTransform({
            translate(center.x, center.y)
            rotate(if (marker.rotation) current.rotation else 0f, pivot = Offset.Zero)
            translate(-width / 2f, anchorY)
        }) {
            drawImage(
                image = image,
                dstSize = IntSize(width.roundToInt().coerceAtLeast(1), height.roundToInt().coerceAtLeast(1)),
                filterQuality = FilterQuality.Medium,
            )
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
    vehicleDistance: () -> Double?,
    distanceLimitM: Int,
    marker: com.nortia.app.data.MarkerSettings,
    markerLocalFile: String?,
    snapshots: ManeuverSnapshots,
    night: Boolean,
    onFrameMeasured: (IntSize) -> Unit,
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
                    snapshots = snapshots,
                    night = night,
                    onFrameMeasured = onFrameMeasured,
                    vehicleDistance = vehicleDistance,
                    progressFraction = Maneuver2DEngine.progressFraction(candidate.distanceMeters, distanceLimitM),
                    marker = marker,
                    markerLocalFile = markerLocalFile,
                    modifier = Modifier.fillMaxSize(),
                    reduceMotion = reduceMotion,
                )
            }
            // Con un solo carril no hay nada que elegir.
            if (candidate.lanes.size > 1) {
                LaneStrip(
                    lanes = candidate.lanes,
                    maneuverType = candidate.type,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(LANE_STRIP_DP.dp)
                        .padding(start = 8.dp, end = 8.dp, bottom = 8.dp),
                )
            }
        }
    }
}
