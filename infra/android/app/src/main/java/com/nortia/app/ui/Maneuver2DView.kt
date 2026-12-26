package com.nortia.app.ui

import android.graphics.Paint
import android.graphics.Typeface
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Paint as LayerPaint
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import com.nortia.app.data.LaneDirection
import com.nortia.app.data.LaneGuidance
import com.nortia.app.data.Maneuver2DCandidate
import com.nortia.app.data.Maneuver2DDirection
import com.nortia.app.data.Maneuver2DEngine
import com.nortia.app.data.Maneuver2DGeometry
import com.nortia.app.data.Maneuver2DKind
import com.nortia.app.data.Maneuver2DProjectedPoint
import com.nortia.app.data.MarkerAssets
import com.nortia.app.data.MarkerSettings
import com.nortia.app.data.MarkerSizing
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

private const val STAGE_FADE_MS = 280

/** Colores del esquema de respaldo. */
private class FallbackPalette(
    val background: Color,
    val park: Color,
    val water: Color,
    val block: Color,
    val blockEdge: Color,
    val minorRoad: Color,
    val road: Color,
    val roadEdge: Color,
    val laneLine: Color,
    val laneArrow: Color,
)

private val DAY_FALLBACK = FallbackPalette(
    background = Color(0xFFEDF0ED),
    park = Color(0xFFD2E4D1),
    water = Color(0xFF9FC9D9),
    block = Color(0xFFD9D6CD),
    blockEdge = Color(0xFFC4BEB1),
    minorRoad = Color(0xFFD0CCC1),
    road = Color(0xFFFFFEFA),
    roadEdge = Color(0xFF89969B),
    laneLine = Color(0xFFD4CDBF),
    laneArrow = Color(0xFF8B8578),
)

private val NIGHT_FALLBACK = FallbackPalette(
    background = Color(0xFF0E1F31),
    park = Color(0xFF123433),
    water = Color(0xFF0B3450),
    block = Color(0xFF1F3042),
    blockEdge = Color(0xFF33465A),
    minorRoad = Color(0xFF2C3F53),
    road = Color(0xFF53677C),
    roadEdge = Color(0xFF05101B),
    laneLine = Color(0xFF8395A8),
    laneArrow = Color(0xFFC3D0DD),
)

@Composable
internal fun Maneuver2DView(
    candidate: Maneuver2DCandidate,
    geometry: Maneuver2DGeometry,
    snapshots: ManeuverSnapshots,
    night: Boolean,
    vehicleDistance: () -> Double?,
    progressFraction: Float,
    marker: MarkerSettings,
    markerLocalFile: String?,
    modifier: Modifier = Modifier,
    reduceMotion: Boolean = false,
    onFrameMeasured: (IntSize) -> Unit = {},
) {
    val context = LocalContext.current
    var size by remember { mutableStateOf(IntSize.Zero) }
    // Se conservan entre etapas de la misma maniobra: la escena no vuelve al
    // esquema mientras llega el acercamiento.
    var shown by remember(geometry.groupId) { mutableStateOf<ManeuverSnapshot?>(null) }
    var outgoing by remember(geometry.groupId) { mutableStateOf<ManeuverSnapshot?>(null) }
    val reveal = remember(geometry.groupId) { Animatable(1f) }
    var failed by remember(geometry.groupId) { mutableStateOf(false) }
    var flowElapsedMs by remember(geometry.groupId) { mutableStateOf(0L) }
    val markerBitmap = remember(marker.preset, markerLocalFile) {
        MarkerAssets.loadBitmap(context, marker.preset, markerLocalFile)?.asImageBitmap()
    }

    LaunchedEffect(geometry.groupId, reduceMotion, shown != null) {
        if (reduceMotion || shown == null) {
            flowElapsedMs = 0L
            return@LaunchedEffect
        }
        var startNs = 0L
        while (true) {
            withFrameNanos { frameNs ->
                if (startNs == 0L) startNs = frameNs
                flowElapsedMs = (frameNs - startNs) / 1_000_000L
            }
        }
    }

    LaunchedEffect(geometry.id, night, size) {
        if (size.width <= 0 || size.height <= 0) return@LaunchedEffect
        onFrameMeasured(size)
        failed = false
        val next = snapshots.load(ManeuverSnapshotRequest(geometry, night, size))
        if (next == null) {
            failed = true
            return@LaunchedEffect
        }
        val previous = shown?.takeIf { it !== next && it.fits(size) }
        if (previous == null || reduceMotion) {
            shown = next
            return@LaunchedEffect
        }
        try {
            reveal.snapTo(0f)
            outgoing = previous
            shown = next
            reveal.animateTo(1f, tween(STAGE_FADE_MS, easing = FastOutSlowInEasing))
        } finally {
            outgoing = null
        }
    }

    val current = shown?.takeIf { it.fits(size) }
    Box(
        modifier = modifier
            .onSizeChanged { size = it },
    ) {
        Canvas(Modifier.fillMaxSize().clipToBounds()) {
            // Se lee al dibujar: el auto avanza en cada cuadro sin recomponer la vista.
            val distanceAlong = vehicleDistance() ?: geometry.route.firstOrNull()?.distance ?: 0.0
            if (current != null) {
                val before = outgoing
                val progress = if (before == null) 1f else reveal.value
                if (before != null) {
                    // La captura anterior crece mientras entra la nueva: se lee como un acercamiento.
                    drawSnapshotLayer(before, 1f + 0.14f * progress, 1f) {
                        drawMapSnapshot(before, distanceAlong, marker, markerBitmap, flowElapsedMs, night)
                    }
                }
                drawSnapshotLayer(current, 0.94f + 0.06f * progress, progress) {
                    drawMapSnapshot(current, distanceAlong, marker, markerBitmap, flowElapsedMs, night)
                }
            } else {
                // El esquema se muestra de inmediato mientras llega la captura del mapa.
                drawFallbackManeuverScene(
                    candidate, marker, markerBitmap, if (night) NIGHT_FALLBACK else DAY_FALLBACK,
                )
            }
            drawProgressBar(progressFraction)
        }
        if (current == null && !failed) {
            CircularProgressIndicator(
                modifier = Modifier.align(Alignment.Center).size(16.dp),
                strokeWidth = 2.dp,
                color = Color(0xFF2F6EE8),
            )
        }
    }
}

/** Ajusta una captura al recuadro cubriéndolo, con zoom y opacidad de la transición. */
private fun DrawScope.drawSnapshotLayer(
    snapshot: ManeuverSnapshot,
    zoom: Float,
    alpha: Float,
    content: DrawScope.() -> Unit,
) {
    if (alpha <= 0f) return
    val cover = max(size.width / snapshot.size.width, size.height / snapshot.size.height)
    val canvas = drawContext.canvas
    if (alpha < 1f) canvas.saveLayer(Rect(Offset.Zero, size), LayerPaint().apply { this.alpha = alpha })
    withTransform({
        translate(
            (size.width - snapshot.size.width * cover) / 2f,
            (size.height - snapshot.size.height * cover) / 2f,
        )
        scale(cover, cover, Offset.Zero)
        scale(zoom, zoom, Offset(snapshot.size.width / 2f, snapshot.size.height / 2f))
    }) { content() }
    if (alpha < 1f) canvas.restore()
}

private fun DrawScope.drawMapSnapshot(
    snapshot: ManeuverSnapshot,
    vehicleDistance: Double,
    marker: MarkerSettings,
    markerBitmap: ImageBitmap?,
    flowElapsedMs: Long,
    night: Boolean,
) {
    val w = snapshot.size.width.toFloat()
    val h = snapshot.size.height.toFloat()
    if (w <= 0f || h <= 0f) return
    drawImage(
        image = snapshot.image,
        dstOffset = IntOffset.Zero,
        dstSize = IntSize(w.roundToInt().coerceAtLeast(1), h.roundToInt().coerceAtLeast(1)),
        filterQuality = FilterQuality.Medium,
    )
    val route = snapshot.route
    if (route.size < 2) return
    val minDim = min(w, h)
    val routeCore = (minDim * 0.040f).coerceIn(4.dp.toPx(), 9.dp.toPx())
    val routeCasing = routeCore * 1.72f
    val routeHalo = routeCasing + 3.dp.toPx()
    val firstD = route.first().distance
    val lastD = route.last().distance
    val target = vehicleDistance.coerceIn(firstD, lastD)
    val vehicle = Maneuver2DEngine.pointOnProjectedRoute(route, target) ?: return

    // La ruta visible empieza en el vehículo y termina en el destino de la maniobra.
    val visible = ArrayList<Maneuver2DProjectedPoint>()
    visible.add(Maneuver2DProjectedPoint(vehicle.x, vehicle.y, target))
    for (point in route) {
        if (point.distance > target + 0.05) visible.add(point)
    }
    if (visible.size < 2) return
    val path = Path().apply {
        moveTo(visible.first().x, visible.first().y)
        for (i in 1 until visible.size) lineTo(visible[i].x, visible[i].y)
    }
    drawPath(
        path = path,
        color = Color(0xFF102746).copy(alpha = 0.74f),
        style = Stroke(width = routeHalo, cap = StrokeCap.Round, join = StrokeJoin.Round),
    )
    drawPath(
        path = path,
        color = Color(0xFFF8FCFF).copy(alpha = 0.97f),
        style = Stroke(width = routeCasing, cap = StrokeCap.Round, join = StrokeJoin.Round),
    )
    drawPath(
        path = path,
        brush = Brush.linearGradient(
            colors = listOf(Color(0xFF58B8FF), Color(0xFF2778F5), Color(0xFF1749BA)),
            start = Offset(visible.first().x, visible.first().y),
            end = Offset(visible.last().x, visible.last().y),
        ),
        style = Stroke(width = routeCore, cap = StrokeCap.Round, join = StrokeJoin.Round),
    )
    drawPath(
        path = path,
        color = Color(0xFFC8EEFF).copy(alpha = 0.68f),
        style = Stroke(
            width = max(1.4.dp.toPx(), routeCore * 0.14f),
            cap = StrokeCap.Round,
            join = StrokeJoin.Round,
            pathEffect = PathEffect.dashPathEffect(
                floatArrayOf(routeCore * 0.22f, routeCore * 1.65f),
                flowDashPhase(flowElapsedMs, RouteLineFlow.SPEED_DP_PER_SECOND, routeCore * 1.87f),
            ),
        ),
    )

    // Pequeñas flechas de sentido sobre la ruta.
    val cueSpacing = (minDim * 0.18f).coerceIn(22.dp.toPx(), 44.dp.toPx())
    var cueDistance: Double = target + minOf(cueSpacing * 0.8f, ((lastD - target) * 0.25).toFloat()).toDouble()
    var cueIndex = 0
    while (cueDistance < lastD - (routeCore * 1.8f).toDouble() && cueIndex < 10) {
        val cue = Maneuver2DEngine.pointOnProjectedRoute(route, cueDistance)
        if (cue != null) {
            val cueSize = max(3.4.dp.toPx(), routeCore * 0.42f)
            drawArrowChevron(cue.x, cue.y, cue.angle, cueSize, Color(0xFFEFFAFF), Color(0xFF1761BE), 0.12f)
        }
        cueDistance += cueSpacing.toDouble()
        cueIndex++
    }

    // Punto de acción (giro/glorieta).
    val action = snapshot.action
    if (action != null) {
        val distanceFromVehicle = kotlin.math.hypot((action.x - vehicle.x).toDouble(), (action.y - vehicle.y).toDouble())
        if (distanceFromVehicle > routeCore * 2.2) {
            val dot = (routeCore * 0.72f).coerceAtLeast(3.5.dp.toPx())
            drawCircle(Color(0xFFFFC42D).copy(alpha = 0.22f), radius = dot * 2.35f, center = Offset(action.x, action.y))
            drawCircle(Color(0xFFFFFDF7), radius = dot * 1.55f, center = Offset(action.x, action.y))
            drawCircle(
                color = Color(0xFFE9AD21),
                radius = dot * 1.55f,
                center = Offset(action.x, action.y),
                style = Stroke(width = max(1.2.dp.toPx(), dot * 0.22f)),
            )
            drawCircle(Color(0xFFF3B91E), radius = dot * 0.72f, center = Offset(action.x, action.y))
        }
    }

    // Flecha de destino al final de la ruta.
    val arrowSize = (minDim * 0.048f).coerceIn(8.dp.toPx(), 17.dp.toPx())
    drawDestinationArrow(snapshot.arrow.x, snapshot.arrow.y, snapshot.arrow.angle, arrowSize)

    // Marcador del vehículo con el preset configurado por la persona.
    val baseSize = (minDim * 0.105f).coerceIn(20.dp.toPx(), 34.dp.toPx()) *
        MarkerSizing.normalizeMarkerScale(marker.scale)
    val angle = if (marker.rotation) vehicle.angle else 0f
    drawCircle(
        color = Color.White.copy(alpha = if (night) 0.30f else 0.58f),
        radius = baseSize * 0.58f,
        center = Offset(vehicle.x, vehicle.y),
    )
    if (markerBitmap != null) {
        val anchorOffset = markerAnchorOffset(marker.anchor, baseSize)
        withTransform({
            translate(vehicle.x, vehicle.y)
            rotate(degrees = angle, pivot = Offset.Zero)
        }) {
            drawImage(
                image = markerBitmap,
                dstOffset = IntOffset(anchorOffset.x.roundToInt(), anchorOffset.y.roundToInt()),
                dstSize = IntSize(baseSize.roundToInt().coerceAtLeast(1), baseSize.roundToInt().coerceAtLeast(1)),
                filterQuality = FilterQuality.Medium,
            )
        }
    } else {
        drawCarArrow(vehicle.x, vehicle.y, vehicle.angle, baseSize * 0.48f)
    }
}

private fun markerAnchorOffset(anchor: String, size: Float): Offset = when (anchor) {
    "top" -> Offset(-size / 2f, 0f)
    "bottom" -> Offset(-size / 2f, -size)
    else -> Offset(-size / 2f, -size / 2f)
}

private fun DrawScope.drawFallbackVehicle(
    x: Float,
    y: Float,
    angle: Float,
    marker: MarkerSettings,
    markerBitmap: ImageBitmap?,
) {
    val baseSize = 50f * MarkerSizing.normalizeMarkerScale(marker.scale)
    drawCircle(
        color = Color.White.copy(alpha = 0.58f),
        radius = baseSize * 0.58f,
        center = Offset(x, y),
    )
    if (markerBitmap != null) {
        val anchorOffset = markerAnchorOffset(marker.anchor, baseSize)
        val markerAngle = if (marker.rotation) angle else 0f
        withTransform({
            translate(x, y)
            rotate(degrees = markerAngle, pivot = Offset.Zero)
            translate(anchorOffset.x, anchorOffset.y)
            scale(
                scaleX = baseSize / markerBitmap.width.coerceAtLeast(1),
                scaleY = baseSize / markerBitmap.height.coerceAtLeast(1),
                pivot = Offset.Zero,
            )
        }) {
            drawImage(
                image = markerBitmap,
                topLeft = Offset.Zero,
            )
        }
    } else {
        drawCarArrow(x, y, angle, baseSize * 0.48f)
    }
}

private fun DrawScope.drawProgressBar(fraction: Float) {
    val w = size.width
    val h = size.height
    if (w <= 0f || h <= 0f) return
    val barWidth = 4.5.dp.toPx()
    val barHeight = (h * 0.58f).coerceAtLeast(44.dp.toPx())
    val left = w - 9.dp.toPx() - barWidth
    val top = (h - barHeight) / 2f
    drawRoundRect(
        color = Color(0xFF0B1A2B).copy(alpha = 0.28f),
        topLeft = Offset(left, top),
        size = Size(barWidth, barHeight),
        cornerRadius = CornerRadius(barWidth / 2f),
    )
    drawRoundRect(
        color = Color.White.copy(alpha = 0.82f),
        topLeft = Offset(left, top),
        size = Size(barWidth, barHeight),
        cornerRadius = CornerRadius(barWidth / 2f),
        style = Stroke(width = 1.dp.toPx()),
    )
    val clamped = fraction.coerceIn(0f, 1f)
    if (clamped > 0f) {
        val fillHeight = (barHeight * clamped).coerceAtLeast(1f)
        drawRoundRect(
            brush = Brush.verticalGradient(
                colors = listOf(Color(0xFF62A8FF), Color(0xFF2F6EE8), Color(0xFF1D4ED8)),
                startY = top + barHeight - fillHeight,
                endY = top + barHeight,
            ),
            topLeft = Offset(left + 1.dp.toPx(), top + barHeight - fillHeight - 1.dp.toPx()),
            size = Size(barWidth - 2.dp.toPx(), fillHeight),
            cornerRadius = CornerRadius((barWidth - 2.dp.toPx()) / 2f),
        )
    }
}

private object RouteLineFlow {
    const val SPEED_DP_PER_SECOND = 18f
}

private fun DrawScope.flowDashPhase(elapsedMs: Long, speedDpPerSecond: Float, cyclePx: Float): Float {
    if (elapsedMs <= 0L || cyclePx <= 0f) return 0f
    val seconds = elapsedMs / 1000f
    val advance = (seconds * speedDpPerSecond * density) % cyclePx
    // Desfase negativo para que los guiones avancen hacia el destino.
    return if (advance <= 0f) 0f else cyclePx - advance
}

private fun rotatePoint(x: Float, y: Float, degrees: Float): Offset {
    val rad = degrees * PI / 180.0
    val c = cos(rad).toFloat()
    val s = sin(rad).toFloat()
    return Offset(x * c - y * s, x * s + y * c)
}

private fun DrawScope.drawArrowChevron(
    x: Float,
    y: Float,
    angle: Float,
    size: Float,
    fill: Color,
    stroke: Color,
    strokeAlpha: Float,
) {
    val raw = listOf(
        0f to -size,
        size * 0.72f to size * 0.72f,
        0f to size * 0.24f,
        -size * 0.72f to size * 0.72f,
    )
    val path = Path()
    raw.forEachIndexed { index, (px, py) ->
        val p = rotatePoint(px, py, angle)
        if (index == 0) path.moveTo(x + p.x, y + p.y) else path.lineTo(x + p.x, y + p.y)
    }
    path.close()
    drawPath(path, color = fill, alpha = 0.94f)
    drawPath(path, color = stroke, alpha = strokeAlpha, style = Stroke(width = max(0.8f, size * 0.12f)))
}

private fun DrawScope.drawDestinationArrow(x: Float, y: Float, angle: Float, size: Float) {
    val rawOuter = listOf(
        0f to -size * 1.28f,
        size * 0.96f to size * 0.65f,
        0f to size * 0.12f,
        -size * 0.96f to size * 0.65f,
    )
    val outer = Path()
    rawOuter.forEachIndexed { index, (px, py) ->
        val p = rotatePoint(px, py, angle)
        if (index == 0) outer.moveTo(x + p.x, y + p.y) else outer.lineTo(x + p.x, y + p.y)
    }
    outer.close()
    drawPath(outer, color = Color(0xFF133366))
    drawPath(outer, color = Color.White, style = Stroke(width = max(1.8.dp.toPx(), size * 0.22f), join = StrokeJoin.Round))
    val rawInner = listOf(
        0f to -size * 0.94f,
        size * 0.57f to size * 0.40f,
        0f to size * 0.08f,
        -size * 0.57f to size * 0.40f,
    )
    val inner = Path()
    rawInner.forEachIndexed { index, (px, py) ->
        val p = rotatePoint(px, py, angle)
        if (index == 0) inner.moveTo(x + p.x, y + p.y) else inner.lineTo(x + p.x, y + p.y)
    }
    inner.close()
    drawPath(inner, color = Color(0xFF42A7FF))
}

private fun DrawScope.drawCarArrow(x: Float, y: Float, angle: Float, size: Float) {
    val raw = listOf(
        0f to -size * 1.28f,
        size * 0.9f to size * 0.85f,
        0f to size * 0.50f,
        -size * 0.9f to size * 0.85f,
    )
    val path = Path()
    raw.forEachIndexed { index, (px, py) ->
        val p = rotatePoint(px, py, angle)
        if (index == 0) path.moveTo(x + p.x, y + p.y) else path.lineTo(x + p.x, y + p.y)
    }
    path.close()
    drawPath(path, color = Color(0xFFE5484D))
    drawPath(path, color = Color.White, style = Stroke(width = max(1.6.dp.toPx(), size * 0.20f), join = StrokeJoin.Round))
}

/* ── Fallback 2D: mapa esquemático mientras carga o sin conexión ─────────── */

private data class BlockRect(val x: Float, val y: Float, val w: Float, val h: Float)

private val FALLBACK_BLOCKS = listOf(
    BlockRect(28f, 28f, 130f, 68f), BlockRect(194f, 24f, 92f, 56f), BlockRect(322f, 30f, 110f, 54f),
    BlockRect(560f, 24f, 114f, 62f), BlockRect(698f, 34f, 76f, 70f),
    BlockRect(24f, 122f, 106f, 60f), BlockRect(176f, 112f, 142f, 48f), BlockRect(368f, 112f, 90f, 46f),
    BlockRect(520f, 108f, 96f, 56f), BlockRect(650f, 116f, 118f, 60f),
    BlockRect(30f, 338f, 106f, 76f), BlockRect(170f, 326f, 118f, 68f), BlockRect(590f, 330f, 92f, 70f),
    BlockRect(698f, 332f, 74f, 82f), BlockRect(28f, 438f, 108f, 36f), BlockRect(174f, 432f, 92f, 40f),
    BlockRect(478f, 430f, 86f, 42f), BlockRect(606f, 438f, 106f, 36f), BlockRect(726f, 438f, 50f, 36f),
)

private fun DrawScope.drawFallbackManeuverScene(
    candidate: Maneuver2DCandidate,
    marker: MarkerSettings,
    markerBitmap: ImageBitmap?,
    colors: FallbackPalette,
) {
    val w = size.width
    val h = size.height
    if (w <= 0f || h <= 0f) return
    val worldW = 800f
    val worldH = 480f
    val scale = max(w / worldW, h / worldH)
    val dx = (w - worldW * scale) / 2f
    val dy = (h - worldH * scale) / 2f
    withTransform({
        translate(dx, dy)
        scale(scale, scale, Offset.Zero)
    }) {
        drawRect(colors.background, topLeft = Offset.Zero, size = Size(worldW, worldH))
        drawRoundRect(colors.park, topLeft = Offset(18f, 260f), size = Size(168f, 74f), cornerRadius = CornerRadius(12f))
        drawOval(colors.water.copy(alpha = 0.72f), topLeft = Offset(655f, 352f), size = Size(170f, 80f))
        // Bloques de edificios
        for (b in FALLBACK_BLOCKS) {
            drawRoundRect(
                color = colors.block,
                topLeft = Offset(b.x, b.y),
                size = Size(b.w, b.h),
                cornerRadius = CornerRadius(6f),
            )
            drawRoundRect(
                color = colors.blockEdge,
                topLeft = Offset(b.x, b.y),
                size = Size(b.w, b.h),
                cornerRadius = CornerRadius(6f),
                style = Stroke(width = 1.5f),
            )
        }
        // Calles secundarias
        val minor = colors.minorRoad
        for (y in listOf(102f, 188f, 304f, 414f)) drawLine(minor, Offset(0f, y), Offset(worldW, y), strokeWidth = 3f)
        for (x in listOf(150f, 556f, 742f)) drawLine(minor, Offset(x, 0f), Offset(x, worldH), strokeWidth = 3f)

        when (candidate.kind) {
            Maneuver2DKind.ROUNDABOUT -> drawFallbackRoundabout(candidate, marker, markerBitmap, colors)
            Maneuver2DKind.LANES -> drawFallbackLanes(candidate, marker, markerBitmap, colors)
            Maneuver2DKind.TUNNEL, Maneuver2DKind.BRIDGE -> drawFallbackPassage(candidate, marker, markerBitmap, colors)
            Maneuver2DKind.TURN -> drawFallbackTurn(candidate, marker, markerBitmap, colors)
        }
    }
}

private fun DrawScope.fallbackRoadLine(colors: FallbackPalette, x1: Float, y1: Float, x2: Float, y2: Float, width: Float = 74f) {
    drawLine(colors.roadEdge, Offset(x1, y1), Offset(x2, y2), strokeWidth = width + 5f, cap = StrokeCap.Round)
    drawLine(colors.road, Offset(x1, y1), Offset(x2, y2), strokeWidth = width, cap = StrokeCap.Round)
}

private fun DrawScope.fallbackRoutePath(path: Path, width: Float = 12f) {
    drawPath(path, color = Color(0xFF102746).copy(alpha = 0.78f), style = Stroke(width = width + 12f, cap = StrokeCap.Round, join = StrokeJoin.Round))
    drawPath(path, color = Color(0xFFF8FCFF), style = Stroke(width = width + 7f, cap = StrokeCap.Round, join = StrokeJoin.Round))
    drawPath(path, color = Color(0xFF1D4ED8), style = Stroke(width = width, cap = StrokeCap.Round, join = StrokeJoin.Round))
    drawPath(
        path,
        color = Color(0xFF9CC4FF).copy(alpha = 0.9f),
        style = Stroke(
            width = max(1.8f, width * 0.2f),
            cap = StrokeCap.Round,
            join = StrokeJoin.Round,
            pathEffect = PathEffect.dashPathEffect(floatArrayOf(7f, 11f)),
        ),
    )
}

private fun DrawScope.fallbackEndArrow(x: Float, y: Float, angle: Float, size: Float = 17f) {
    val path = Path()
    val points = listOf(0f to -size * 1.25f, size * 0.72f to size * 0.62f, 0f to size * 0.30f, -size * 0.72f to size * 0.62f)
    points.forEachIndexed { i, (px, py) ->
        val p = rotatePoint(px, py, angle)
        if (i == 0) path.moveTo(x + p.x, y + p.y) else path.lineTo(x + p.x, y + p.y)
    }
    path.close()
    drawPath(path, color = Color(0xFF1D4ED8))
    drawPath(path, color = Color.White, style = Stroke(width = 3f, join = StrokeJoin.Round))
}

private fun DrawScope.drawFallbackTurn(
    candidate: Maneuver2DCandidate,
    marker: MarkerSettings,
    markerBitmap: ImageBitmap?,
    colors: FallbackPalette,
) {
    fallbackRoadLine(colors, 400f, 520f, 400f, -30f, 86f)
    fallbackRoadLine(colors, -30f, 260f, 830f, 260f, 86f)
    val dir = candidate.direction
    val left = dir == Maneuver2DDirection.LEFT || dir == Maneuver2DDirection.SLIGHT_LEFT || dir == Maneuver2DDirection.SHARP_LEFT
    val right = dir == Maneuver2DDirection.RIGHT || dir == Maneuver2DDirection.SLIGHT_RIGHT || dir == Maneuver2DDirection.SHARP_RIGHT
    val uturn = dir == Maneuver2DDirection.UTURN
    val straight = !left && !right && !uturn
    val path = Path()
    val carX: Float
    val endX: Float
    val endY: Float
    val endAngle: Float
    when {
        uturn -> {
            carX = 455f
            path.moveTo(carX, 430f)
            path.lineTo(carX, 225f)
            path.quadraticBezierTo(carX, 170f, 390f, 170f)
            path.quadraticBezierTo(335f, 170f, 335f, 225f)
            path.lineTo(335f, 350f)
            endX = 335f; endY = 350f; endAngle = 180f
        }
        straight -> {
            carX = 400f
            path.moveTo(400f, 430f); path.lineTo(400f, 175f)
            endX = 400f; endY = 175f; endAngle = 0f
        }
        left -> {
            carX = 430f
            path.moveTo(carX, 430f); path.lineTo(carX, 290f)
            path.quadraticBezierTo(carX, 248f, 386f, 248f)
            path.lineTo(175f, 248f)
            endX = 175f; endY = 248f; endAngle = 270f
        }
        else -> {
            carX = 370f
            path.moveTo(carX, 430f); path.lineTo(carX, 290f)
            path.quadraticBezierTo(carX, 248f, 414f, 248f)
            path.lineTo(625f, 248f)
            endX = 625f; endY = 248f; endAngle = 90f
        }
    }
    fallbackRoutePath(path, 12f)
    fallbackEndArrow(endX, endY, endAngle, 18f)
    drawFallbackVehicle(carX, 408f, 0f, marker, markerBitmap)
}

private fun DrawScope.drawFallbackLanes(
    candidate: Maneuver2DCandidate,
    marker: MarkerSettings,
    markerBitmap: ImageBitmap?,
    colors: FallbackPalette,
) {
    val left = 270f
    val right = 540f
    val top = 88f
    val bottom = 440f
    drawRoundRect(colors.road, topLeft = Offset(left, top), size = Size(right - left, bottom - top), cornerRadius = CornerRadius(16f))
    drawRoundRect(colors.roadEdge, topLeft = Offset(left, top), size = Size(right - left, bottom - top), cornerRadius = CornerRadius(16f), style = Stroke(width = 4f))
    val laneWidth = (right - left) / 3f
    val recommended = when (candidate.direction) {
        Maneuver2DDirection.LEFT, Maneuver2DDirection.SHARP_LEFT -> 0
        Maneuver2DDirection.RIGHT, Maneuver2DDirection.SHARP_RIGHT -> 2
        else -> 1
    }
    for (lane in 0 until 3) {
        val laneLeft = left + laneWidth * lane
        val center = laneLeft + laneWidth / 2f
        if (lane > 0) {
            drawLine(
                color = if (lane - 1 == recommended || lane == recommended) Color(0xFF8E99A6) else colors.laneLine,
                start = Offset(laneLeft, top + 12f),
                end = Offset(laneLeft, bottom - 12f),
                strokeWidth = 3f,
                pathEffect = PathEffect.dashPathEffect(floatArrayOf(11f, 12f)),
            )
        }
        if (lane == recommended) {
            drawRoundRect(
                color = Color(0xFF1D4ED8).copy(alpha = 0.10f),
                topLeft = Offset(laneLeft + 4f, top + 5f),
                size = Size(laneWidth - 8f, bottom - top - 10f),
                cornerRadius = CornerRadius(12f),
            )
        }
        val arrowDirection = when (lane) {
            recommended -> LaneGuidance.forManeuver(candidate.direction)
            0 -> LaneDirection.LEFT
            2 -> LaneDirection.RIGHT
            else -> LaneDirection.STRAIGHT
        }
        val arrowScale = 1.1f
        drawLaneArrow(
            direction = arrowDirection,
            color = if (lane == recommended) Color(0xFF1D4ED8) else colors.laneArrow,
            topLeft = Offset(center - LANE_ARROW_BOX * arrowScale / 2f, 222f),
            scale = arrowScale,
        )
    }
    val routeX = left + laneWidth * recommended + laneWidth / 2f
    val path = Path().apply {
        moveTo(routeX, 420f)
        lineTo(routeX, 104f)
    }
    fallbackRoutePath(path, 10f)
    fallbackEndArrow(routeX, 98f, 0f, 17f)
    drawFallbackVehicle(routeX, 398f, 0f, marker, markerBitmap)
}

private fun DrawScope.drawFallbackRoundabout(
    candidate: Maneuver2DCandidate,
    marker: MarkerSettings,
    markerBitmap: ImageBitmap?,
    colors: FallbackPalette,
) {
    val cx = 400f
    val cy = 242f
    val rx = 160f
    val ry = 106f
    fallbackRoadLine(colors, cx, 520f, cx, cy + ry - 40f, 78f)
    val exit = (candidate.roundaboutExit ?: 2).coerceIn(1, 6)
    val exitAngle = -140f + ((exit - 1) * 360f / 6f)
    val rad = exitAngle * PI.toFloat() / 180f
    val outX = cx + cos(rad) * (rx + 170f)
    val outY = cy + sin(rad) * (ry + 128f)
    fallbackRoadLine(colors, cx + cos(rad) * (rx - 20f), cy + sin(rad) * (ry - 20f), outX, outY, 74f)
    drawOval(colors.roadEdge, topLeft = Offset(cx - rx - 8f, cy - ry - 8f), size = Size((rx + 8f) * 2f, (ry + 8f) * 2f), style = Stroke(width = 92f, cap = StrokeCap.Round))
    drawOval(colors.road, topLeft = Offset(cx - rx, cy - ry), size = Size(rx * 2f, ry * 2f), style = Stroke(width = 84f, cap = StrokeCap.Round))
    drawOval(colors.park, topLeft = Offset(cx - rx + 62f, cy - ry + 48f), size = Size((rx - 62f) * 2f, (ry - 48f) * 2f))
    drawOval(Color(0xFFBCCCB2), topLeft = Offset(cx - rx + 62f, cy - ry + 48f), size = Size((rx - 62f) * 2f, (ry - 48f) * 2f), style = Stroke(width = 3f))
    drawCircle(Color(0xFF6D9D6D), radius = 12f, center = Offset(cx - 34f, cy - 12f))
    drawCircle(Color(0xFF7CA97B), radius = 9f, center = Offset(cx + 38f, cy + 8f))

    val routeRx = rx - 26f
    val routeRy = ry - 20f
    val arcEndX = cx + cos(rad) * routeRx
    val arcEndY = cy + sin(rad) * routeRy
    val path = Path().apply {
        moveTo(cx, 435f)
        lineTo(cx, cy + routeRy)
        arcTo(
            rect = Rect(cx - routeRx, cy - routeRy, cx + routeRx, cy + routeRy),
            startAngleDegrees = 90f,
            sweepAngleDegrees = -((exitAngle - 90f + 360f) % 360f).let { if (it <= 0f) 360f else it },
            forceMoveTo = false,
        )
        lineTo(outX, outY)
    }
    fallbackRoutePath(path, 12f)
    fallbackEndArrow(outX, outY, exitAngle + 90f, 18f)
    drawFallbackVehicle(cx, 408f, 0f, marker, markerBitmap)
    drawCircle(Color(0xFFF2C200), radius = 21f, center = Offset(cx, cy))
    drawCircle(Color.White, radius = 21f, center = Offset(cx, cy), style = Stroke(width = 3f))
    val paint = Paint().apply {
        isAntiAlias = true
        color = Color(0xFF3A2D00).toArgb()
        textSize = 20f
        typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        textAlign = Paint.Align.CENTER
    }
    drawContext.canvas.nativeCanvas.drawText(exit.toString(), cx, cy + 7f, paint)
}

private fun DrawScope.drawFallbackPassage(
    candidate: Maneuver2DCandidate,
    marker: MarkerSettings,
    markerBitmap: ImageBitmap?,
    colors: FallbackPalette,
) {
    val tunnel = candidate.kind == Maneuver2DKind.TUNNEL
    if (!tunnel) {
        drawRect(colors.water.copy(alpha = 0.85f), topLeft = Offset(0f, 205f), size = Size(800f, 150f))
    }
    fallbackRoadLine(colors, 400f, 520f, 400f, 100f, 88f)
    if (tunnel) {
        drawRoundRect(Color(0xFF5C5A52), topLeft = Offset(330f, 190f), size = Size(140f, 160f), cornerRadius = CornerRadius(36f))
        drawRoundRect(Color(0xFF3C3B36), topLeft = Offset(344f, 202f), size = Size(112f, 134f), cornerRadius = CornerRadius(26f))
        val portal = Path().apply {
            moveTo(370f, 336f); lineTo(370f, 268f)
            quadraticBezierTo(370f, 234f, 400f, 234f)
            quadraticBezierTo(430f, 234f, 430f, 268f)
            lineTo(430f, 336f); close()
        }
        drawPath(portal, color = Color(0xFF1F2020))
        drawCircle(Color(0xFFF2C200), radius = 4f, center = Offset(374f, 260f))
        drawCircle(Color(0xFFF2C200), radius = 4f, center = Offset(426f, 260f))
    } else {
        drawRect(Color(0xFFD8D3C7), topLeft = Offset(0f, 250f), size = Size(800f, 14f))
        drawLine(Color(0xFF9D9789), Offset(120f, 240f), Offset(120f, 360f), strokeWidth = 4f)
        drawLine(Color(0xFF9D9789), Offset(680f, 240f), Offset(680f, 360f), strokeWidth = 4f)
    }
    val path = Path().apply {
        moveTo(400f, 432f)
        lineTo(400f, 138f)
    }
    fallbackRoutePath(path, 12f)
    fallbackEndArrow(400f, 132f, 0f, 18f)
    drawFallbackVehicle(400f, 410f, 0f, marker, markerBitmap)
}
