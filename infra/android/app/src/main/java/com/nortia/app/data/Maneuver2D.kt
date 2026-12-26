package com.nortia.app.data

import kotlin.math.PI
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.ln
import kotlin.math.log2
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin

enum class Maneuver2DKind { TURN, LANES, ROUNDABOUT, TUNNEL, BRIDGE }

/**
 * Etapas del acercamiento: cada una es una captura distinta del mapa. Ampliar
 * una sola imagen dejaría borrosas las calles y sus nombres.
 */
enum class ManeuverStage { FAR, MID, NEAR }

enum class Maneuver2DDirection(val wire: String) {
    LEFT("left"),
    SLIGHT_LEFT("slight-left"),
    SHARP_LEFT("sharp-left"),
    RIGHT("right"),
    SLIGHT_RIGHT("slight-right"),
    SHARP_RIGHT("sharp-right"),
    STRAIGHT("straight"),
    UTURN("uturn"),
}

data class Maneuver2DCandidate(
    val id: String,
    val maneuverId: String,
    val kind: Maneuver2DKind,
    val direction: Maneuver2DDirection,
    val distanceMeters: Double,
    val instruction: String,
    val streetName: String?,
    val type: Int,
    val beginDistance: Double,
    val endDistance: Double,
    val roundaboutExit: Int? = null,
    val lanes: List<NavigationLane> = emptyList(),
)

data class Maneuver2DRoutePoint(
    val lng: Double,
    val lat: Double,
    val distance: Double,
)

data class Maneuver2DGeometry(
    val id: String,
    /** Maniobra a la que pertenece; sus etapas comparten este valor. */
    val groupId: String,
    val stage: ManeuverStage,
    val kind: Maneuver2DKind,
    val direction: Maneuver2DDirection,
    val route: List<Maneuver2DRoutePoint>,
    val actionDistance: Double,
    val endDistance: Double,
    val approachBearing: Double,
    val streetName: String?,
    val roundaboutExit: Int?,
)

data class Maneuver2DCamera(
    val centerLat: Double,
    val centerLng: Double,
    val zoom: Double,
    val bearing: Double,
)

data class Maneuver2DProjectedPoint(
    val x: Float,
    val y: Float,
    val distance: Double,
)

data class Maneuver2DArrow(
    val x: Float,
    val y: Float,
    val angle: Float,
)

/**
 * Motor 2D de la vista de maniobra: elige la próxima maniobra, recorta la ruta
 * cercana, calcula una cámara cenital route-up y proyecta la ruta sobre la
 * captura del mapa. Todo es lógica pura para poder probarla con JUnit.
 */
object Maneuver2DEngine {
    private val COMPLEX_TYPES = setOf(17, 18, 19, 20, 21, 25, 26, 27)
    private val NON_VISUAL_TYPES = setOf(0, 1, 2, 3, 4, 7, 8, 22)

    private const val METERS_PER_DEGREE_LAT = 110_540.0
    private const val METERS_PER_DEGREE_LNG_EQUATOR = 111_320.0
    private const val WORLD_METERS = 40_075_016.686
    /** Suficiente para 1 km de aproximación en un recuadro bajo de teléfono. */
    private const val MIN_FIT_ZOOM = 13.0
    private const val MAX_FIT_ZOOM = 18.8
    private const val ROUNDABOUT_ENTER = 26
    private const val MAX_ROUNDABOUT_METERS = 300.0

    private const val MID_STAGE_METERS = 260.0
    private const val NEAR_STAGE_METERS = 90.0
    /** Tramo mínimo que justifica una etapa propia; evita cambios inmediatos. */
    private const val MID_STAGE_SLACK = 60.0
    private const val NEAR_STAGE_SLACK = 40.0
    /** Margen detrás del auto para que entre en la escena desde el primer metro. */
    private const val APPROACH_MARGIN = 18.0
    private const val MAX_APPROACH_METERS = 1_020.0
    private const val MIN_PREFETCH_LEAD_METERS = 200.0
    private const val PREFETCH_LEAD_SECONDS = 12.0

    /**
     * Etapa que toca según lo que falta. Con [previous] solo avanza: el ruido
     * del GPS no hace que la escena se aleje y se acerque.
     */
    fun stageFor(distance: Double, leadMeters: Double, previous: ManeuverStage? = null): ManeuverStage {
        val current = when {
            distance <= NEAR_STAGE_METERS || leadMeters <= NEAR_STAGE_METERS + NEAR_STAGE_SLACK -> ManeuverStage.NEAR
            distance <= MID_STAGE_METERS || leadMeters <= MID_STAGE_METERS + MID_STAGE_SLACK -> ManeuverStage.MID
            else -> ManeuverStage.FAR
        }
        return if (previous != null && previous > current) previous else current
    }

    fun nextStage(stage: ManeuverStage): ManeuverStage? = ManeuverStage.entries.getOrNull(stage.ordinal + 1)

    /** Metros de aproximación que encuadra cada etapa. */
    fun stageApproachMeters(stage: ManeuverStage, leadMeters: Double): Double = when (stage) {
        ManeuverStage.FAR -> min(MAX_APPROACH_METERS, leadMeters + APPROACH_MARGIN)
        ManeuverStage.MID -> stageLimit(leadMeters, MID_STAGE_METERS, MID_STAGE_SLACK)
        ManeuverStage.NEAR -> stageLimit(leadMeters, NEAR_STAGE_METERS, NEAR_STAGE_SLACK)
    }

    private fun stageLimit(leadMeters: Double, limit: Double, slack: Double): Double =
        (if (leadMeters <= limit + slack) leadMeters else limit) + APPROACH_MARGIN

    /** Metros extra con los que se empieza a preparar la escena. */
    fun prefetchLeadMeters(speedMps: Double?): Double =
        max(MIN_PREFETCH_LEAD_METERS, (speedMps ?: 0.0) * PREFETCH_LEAD_SECONDS)

    /**
     * Indica si una captura sirve para un recuadro de tamaño parecido. Se recorta
     * como mucho un 10 %, menos que los márgenes que la cámara deja a la ruta.
     */
    fun captureFitsFrame(capturedWidth: Int, capturedHeight: Int, width: Int, height: Int): Boolean {
        if (capturedWidth <= 0 || capturedHeight <= 0 || width <= 0 || height <= 0) return false
        val scaleX = width.toDouble() / capturedWidth
        val scaleY = height.toDouble() / capturedHeight
        val cover = max(scaleX, scaleY)
        return min(scaleX, scaleY) / cover >= 0.9 && cover in 0.8..1.2
    }

    fun isComplexManeuver(type: Int): Boolean = type in COMPLEX_TYPES

    fun isRenderableManeuver(type: Int): Boolean = type !in NON_VISUAL_TYPES

    fun directionFor(type: Int): Maneuver2DDirection = when (type) {
        14 -> Maneuver2DDirection.SHARP_LEFT
        16, 39 -> Maneuver2DDirection.SLIGHT_LEFT
        3, 15, 19, 21, 24, 38 -> Maneuver2DDirection.LEFT
        11 -> Maneuver2DDirection.SHARP_RIGHT
        9 -> Maneuver2DDirection.SLIGHT_RIGHT
        2, 10, 18, 20, 23, 37 -> Maneuver2DDirection.RIGHT
        12, 13 -> Maneuver2DDirection.UTURN
        else -> Maneuver2DDirection.STRAIGHT
    }

    fun kindFor(type: Int, instruction: String = ""): Maneuver2DKind {
        if (type == 26 || type == 27) return Maneuver2DKind.ROUNDABOUT
        if (type in listOf(17, 18, 19, 20, 21, 25)) return Maneuver2DKind.LANES
        val lower = instruction.lowercase()
        if (lower.contains("túnel") || lower.contains("tunnel")) return Maneuver2DKind.TUNNEL
        if (lower.contains("puente") || lower.contains("bridge")) return Maneuver2DKind.BRIDGE
        return Maneuver2DKind.TURN
    }

    fun candidateFor(
        progress: NavigationProgress?,
        settings: JunctionSettings,
    ): Maneuver2DCandidate? {
        if (progress == null || progress.arrived) return null
        val maneuver = progress.nextManeuver ?: return null
        if (!isRenderableManeuver(maneuver.type)) return null
        val kind = kindFor(maneuver.type, maneuver.instruction)
        val visual = isComplexManeuver(maneuver.type) ||
            kind == Maneuver2DKind.TUNNEL || kind == Maneuver2DKind.BRIDGE
        if (settings.trigger == "complex_only" && !visual) return null
        val distance = max(0.0, maneuver.beginDistance - progress.distanceAlong)
        if (distance > settings.distanceM) return null
        return Maneuver2DCandidate(
            id = "maneuver-${maneuver.id}",
            maneuverId = maneuver.id,
            kind = kind,
            direction = directionFor(maneuver.type),
            distanceMeters = distance,
            instruction = maneuver.instruction,
            streetName = maneuver.streetName,
            type = maneuver.type,
            beginDistance = maneuver.beginDistance,
            endDistance = maneuver.endDistance,
            roundaboutExit = maneuver.roundaboutExit,
            lanes = maneuver.lanes,
        )
    }

    fun buildGeometry(
        candidate: Maneuver2DCandidate,
        route: NavigationRoute,
        stage: ManeuverStage = ManeuverStage.MID,
        leadMeters: Double = 200.0,
    ): Maneuver2DGeometry? {
        if (route.coordinates.size < 2 || route.totalDistance <= 0.0) return null
        val total = route.totalDistance
        val begin = candidate.beginDistance.coerceIn(0.0, total)
        val end = maneuverActionEnd(candidate.type, begin, candidate.endDistance).coerceIn(0.0, total)
        val safeApproach = stageApproachMeters(stage, leadMeters).coerceIn(60.0, MAX_APPROACH_METERS)
        val exitMeters = (safeApproach * 0.58).coerceIn(55.0, 125.0)
        val sliceStart = max(0.0, begin - safeApproach)
        val sliceEnd = min(total, end + exitMeters)
        val points = sliceRoute(route, sliceStart, sliceEnd)
        if (points.size < 2) return null
        val first = points.first()
        val last = points.last()
        val id = listOf(
            candidate.id,
            sliceStart.toInt().toString(),
            sliceEnd.toInt().toString(),
            "%.5f,%.5f".format(java.util.Locale.US, first.lng, first.lat),
            "%.5f,%.5f".format(java.util.Locale.US, last.lng, last.lat),
        ).joinToString(":")
        return Maneuver2DGeometry(
            id = id,
            groupId = candidate.id,
            stage = stage,
            kind = candidate.kind,
            direction = candidate.direction,
            route = points,
            actionDistance = begin,
            endDistance = end,
            approachBearing = approachBearingAt(route, begin, sliceStart, sliceEnd),
            streetName = candidate.streetName,
            roundaboutExit = candidate.roundaboutExit,
        )
    }

    /**
     * En Valhalla `endDistance` es donde empieza la siguiente maniobra, que puede
     * estar a kilómetros. Solo en la entrada a una glorieta marca el final real de
     * la acción (la salida); en lo demás la acción ocurre en `beginDistance`.
     */
    private fun maneuverActionEnd(type: Int, begin: Double, end: Double): Double =
        if (type == ROUNDABOUT_ENTER) end.coerceIn(begin, begin + MAX_ROUNDABOUT_METERS) else begin

    fun fitCamera(geometry: Maneuver2DGeometry, width: Double, height: Double): Maneuver2DCamera {
        val bearing = ((geometry.approachBearing % 360.0) + 360.0) % 360.0
        val radians = bearing * PI / 180.0
        val cosB = cos(radians)
        val sinB = sin(radians)
        val reference = geometry.route.firstOrNull() ?: Maneuver2DRoutePoint(0.0, 0.0, 0.0)
        val lat0 = reference.lat
        val lng0 = reference.lng
        val metersPerLng = METERS_PER_DEGREE_LNG_EQUATOR * cos(lat0 * PI / 180.0)

        var minU = Double.POSITIVE_INFINITY
        var maxU = Double.NEGATIVE_INFINITY
        var minV = Double.POSITIVE_INFINITY
        var maxV = Double.NEGATIVE_INFINITY
        for (point in geometry.route) {
            val east = (point.lng - lng0) * metersPerLng
            val north = (point.lat - lat0) * METERS_PER_DEGREE_LAT
            val u = east * cosB - north * sinB
            val v = -(north * cosB + east * sinB)
            minU = min(minU, u)
            maxU = max(maxU, u)
            minV = min(minV, v)
            maxV = max(maxV, v)
        }
        val safeWidth = max(160.0, width)
        val safeHeight = max(140.0, height)
        val usableWidth = safeWidth * (1.0 - 0.11 - 0.16)
        val usableHeight = safeHeight * (1.0 - 0.11 - 0.12)
        val spanU = max(14.0, maxU - minU)
        val spanV = max(14.0, maxV - minV)
        var metersPerPixel = max(spanU / usableWidth, spanV / usableHeight)
        val metersPerPixelAtZoomZero = WORLD_METERS * cos(lat0 * PI / 180.0) / 512.0
        var zoom = log2(metersPerPixelAtZoomZero / metersPerPixel)
        zoom = zoom.coerceIn(MIN_FIT_ZOOM, MAX_FIT_ZOOM)
        metersPerPixel = metersPerPixelAtZoomZero / 2.0.pow(zoom)

        val centerU = (minU + maxU) / 2.0
        val centerV = (minV + maxV) / 2.0
        val centerEast = centerU * cosB - centerV * sinB
        val centerNorth = -centerU * sinB - centerV * cosB
        return Maneuver2DCamera(
            centerLat = lat0 + centerNorth / METERS_PER_DEGREE_LAT,
            centerLng = lng0 + centerEast / metersPerLng,
            zoom = zoom,
            bearing = bearing,
        )
    }

    fun pointOnProjectedRoute(
        route: List<Maneuver2DProjectedPoint>,
        distance: Double,
    ): Maneuver2DArrow? {
        if (route.isEmpty()) return null
        if (route.size == 1) return Maneuver2DArrow(route[0].x, route[0].y, 0f)
        val first = route.first()
        val last = route.last()
        val target = distance.coerceIn(first.distance, last.distance)
        var index = 0
        while (index < route.size - 2 && route[index + 1].distance < target) index++
        val a = route[index]
        val b = route[index + 1]
        val span = b.distance - a.distance
        val fraction = if (span > 0) (target - a.distance) / span else 0.0
        val dx = (b.x - a.x).toDouble()
        val dy = (b.y - a.y).toDouble()
        val angle = (atan2(dy, dx) * 180.0 / PI + 90.0).toFloat()
        return Maneuver2DArrow(
            x = (a.x + dx * fraction).toFloat(),
            y = (a.y + dy * fraction).toFloat(),
            angle = angle,
        )
    }

    fun progressFraction(distanceMeters: Double, limitMeters: Int): Float {
        if (!distanceMeters.isFinite() || limitMeters <= 0) return 0f
        return (distanceMeters / limitMeters.toDouble()).coerceIn(0.0, 1.0).toFloat()
    }

    private fun coordinateAtDistance(route: NavigationRoute, distance: Double): Maneuver2DRoutePoint {
        val total = route.cumulative.lastOrNull() ?: 0.0
        val target = distance.coerceIn(0.0, total)
        if (route.coordinates.isEmpty()) return Maneuver2DRoutePoint(0.0, 0.0, 0.0)
        var low = 0
        var high = route.coordinates.size - 1
        while (low < high) {
            val middle = (low + high) / 2
            if (route.cumulative.getOrElse(middle) { 0.0 } < target) low = middle + 1 else high = middle
        }
        if (low == 0) {
            val point = route.coordinates[0]
            return Maneuver2DRoutePoint(point.lng, point.lat, target)
        }
        val from = route.cumulative[low - 1]
        val to = route.cumulative[low]
        val span = to - from
        val fraction = if (span > 0) (target - from) / span else 0.0
        val a = route.coordinates[low - 1]
        val b = route.coordinates[low]
        return Maneuver2DRoutePoint(
            lng = a.lng + (b.lng - a.lng) * fraction,
            lat = a.lat + (b.lat - a.lat) * fraction,
            distance = target,
        )
    }

    private fun sliceRoute(route: NavigationRoute, from: Double, to: Double): List<Maneuver2DRoutePoint> {
        val total = route.cumulative.lastOrNull() ?: 0.0
        if (route.coordinates.size < 2 || total <= 0.0) return emptyList()
        val start = from.coerceIn(0.0, total)
        val end = max(to, start).coerceIn(0.0, total)
        val startPoint = coordinateAtDistance(route, start)
        val endPoint = coordinateAtDistance(route, end)
        val points = ArrayList<Maneuver2DRoutePoint>()
        points.add(startPoint)
        for (i in route.coordinates.indices) {
            val pointDistance = route.cumulative[i]
            if (pointDistance <= start + 0.01 || pointDistance >= end - 0.01) continue
            val point = route.coordinates[i]
            points.add(Maneuver2DRoutePoint(point.lng, point.lat, pointDistance))
        }
        val last = points.last()
        if (kotlin.math.abs(last.lng - endPoint.lng) > 1e-9 ||
            kotlin.math.abs(last.lat - endPoint.lat) > 1e-9 ||
            kotlin.math.abs(last.distance - end) > 0.01
        ) {
            points.add(endPoint)
        }
        return points
    }

    private fun directionBetween(from: GeoPoint, to: GeoPoint, fallback: Double = 0.0): Double {
        if (distanceMeters(from, to) < 0.1) return fallback
        return bearingDegrees(from, to)
    }

    private fun approachBearingAt(
        route: NavigationRoute,
        distance: Double,
        fromDistance: Double,
        toDistance: Double,
    ): Double {
        val total = route.cumulative.lastOrNull() ?: 0.0
        val before = coordinateAtDistance(route, (distance - 28.0).coerceIn(fromDistance, total))
        val at = coordinateAtDistance(route, distance.coerceIn(fromDistance, toDistance))
        val direct = directionBetween(GeoPoint(before.lat, before.lng), GeoPoint(at.lat, at.lng))
        if (distanceMeters(GeoPoint(before.lat, before.lng), GeoPoint(at.lat, at.lng)) >= 1.0) return direct
        val start = coordinateAtDistance(route, fromDistance)
        val ahead = coordinateAtDistance(route, (fromDistance + 28.0).coerceIn(fromDistance, toDistance))
        return directionBetween(GeoPoint(start.lat, start.lng), GeoPoint(ahead.lat, ahead.lng))
    }
}
