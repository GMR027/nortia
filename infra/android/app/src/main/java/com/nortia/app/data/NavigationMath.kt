package com.nortia.app.data

import com.nortia.app.i18n.AppLocale
import com.nortia.app.i18n.Strings

import kotlin.math.max

data class NavigationManeuver(
    val id: String,
    val type: Int,
    val instruction: String,
    val verbal: String,
    val beginIndex: Int,
    val endIndex: Int,
    val beginDistance: Double,
    val endDistance: Double,
    val timeSeconds: Double,
    val streetName: String?,
    val roundaboutExit: Int? = null,
    val lanes: List<NavigationLane> = emptyList(),
    val chained: Boolean = false,
)

data class NavigationRoute(
    val coordinates: List<GeoPoint>,
    val cumulative: List<Double>,
    val totalDistance: Double,
    val totalTimeSeconds: Double,
    val maneuvers: List<NavigationManeuver>,
    val destination: String,
    val mode: String,
)

data class NavigationProgress(
    val position: GeoPoint,
    val heading: Double?,
    val distanceAlong: Double,
    val distanceFromRoute: Double,
    val progress: Double,
    val currentManeuver: NavigationManeuver?,
    val nextManeuver: NavigationManeuver?,
    val distanceToNext: Double,
    val remainingDistance: Double,
    val remainingTimeSeconds: Double,
    val arrived: Boolean,
    val nearestIndex: Int,
    /** Maniobra encadenada a la próxima, si llega enseguida. */
    val followingManeuver: NavigationManeuver? = null,
)

fun buildNavigationRoute(plan: RoutePlan): NavigationRoute? {
    val coordinates = plan.coordinates
    if (coordinates.size < 2) return null
    val cumulative = ArrayList<Double>(coordinates.size)
    var total = 0.0
    for (i in coordinates.indices) {
        if (i > 0) total += distanceMeters(coordinates[i - 1], coordinates[i])
        cumulative.add(total)
    }
    if (total <= 0.0) return null
    val maneuvers = plan.maneuvers.map { m ->
        val beginIdx = m.beginIndex.coerceIn(0, coordinates.size - 1)
        val endIdx = m.endIndex.coerceIn(beginIdx, coordinates.size - 1)
        NavigationManeuver(
            id = m.id,
            type = m.type,
            instruction = m.instruction,
            verbal = m.verbal,
            beginIndex = beginIdx,
            endIndex = endIdx,
            beginDistance = cumulative[beginIdx],
            endDistance = cumulative[endIdx],
            timeSeconds = m.timeSeconds,
            streetName = m.streetName,
            roundaboutExit = m.roundaboutExit,
            lanes = m.lanes,
            chained = m.chained,
        )
    }.sortedBy { it.beginDistance }.toMutableList()
    if (maneuvers.isEmpty()) {
        maneuvers.add(
            NavigationManeuver(
                id = "destination",
                type = 4,
                instruction = Strings.tr("Has llegado a tu destino."),
                verbal = Strings.tr("Has llegado a tu destino."),
                beginIndex = coordinates.size - 1,
                endIndex = coordinates.size - 1,
                beginDistance = total,
                endDistance = total,
                timeSeconds = 0.0,
                streetName = null,
            ),
        )
    }
    return NavigationRoute(
        coordinates = coordinates,
        cumulative = cumulative,
        totalDistance = total,
        totalTimeSeconds = plan.durationSeconds.toDouble().coerceAtLeast(0.0),
        maneuvers = maneuvers,
        destination = plan.destination,
        mode = plan.mode,
    )
}

data class RouteMatch(val index: Int, val distanceAlong: Double, val distance: Double)

private const val MATCH_BACK_M = 150.0
private const val MATCH_AHEAD_M = 1_500.0
private const val MATCH_FREE_M = 30.0
private const val MATCH_JUMP_COST = 0.1
private const val MATCH_BACK_COST = 0.3
private const val MATCH_TIE_M = 15.0

/**
 * Ubica la posición sobre la ruta. Una ruta circular, de ida y vuelta o con
 * cruces pasa varias veces por el mismo sitio: con [previousAlong] se prefiere
 * el tramo que continúa el avance, y sin él, la primera pasada.
 */
fun matchRoute(
    route: NavigationRoute,
    position: GeoPoint,
    accuracy: Double,
    previousAlong: Double? = null,
): RouteMatch {
    val last = route.coordinates.size - 2
    fun matchAt(i: Int): RouteMatch {
        val projection = projectOnSegment(position, route.coordinates[i], route.coordinates[i + 1])
        val from = route.cumulative[i]
        val along = from + (route.cumulative[i + 1] - from) * projection.t
        return RouteMatch(i, along.coerceIn(0.0, route.totalDistance), projection.distance)
    }

    if (previousAlong != null) {
        var best: RouteMatch? = null
        var bestCost = Double.POSITIVE_INFINITY
        for (i in 0..last) {
            if (route.cumulative[i + 1] < previousAlong - MATCH_BACK_M) continue
            if (route.cumulative[i] > previousAlong + MATCH_AHEAD_M) break
            val match = matchAt(i)
            val advance = match.distanceAlong - previousAlong
            // Adelantarse mucho cuesta; retroceder cuesta más, o al dar la vuelta
            // en un camino de ida y regreso se quedaría en el tramo de ida.
            val cost = match.distance +
                max(0.0, advance - MATCH_FREE_M) * MATCH_JUMP_COST +
                max(0.0, -advance) * MATCH_BACK_COST
            if (cost < bestCost) {
                bestCost = cost
                best = match
            }
        }
        if (best != null && !isOffRoute(best.distance, accuracy)) return best
    }

    val matches = (0..last).map(::matchAt)
    val nearest = matches.minOf { it.distance }
    val first = matches.indexOfFirst { it.distance <= nearest + MATCH_TIE_M }
    var best = matches[first]
    for (i in first + 1..last) {
        if (matches[i].distance > nearest + MATCH_TIE_M) break
        if (matches[i].distance < best.distance) best = matches[i]
    }
    return best
}

/** Radio de llegada: 25 m, algo más con mal GPS y con tope (igual que en la web). */
fun arrivalThreshold(accuracy: Double): Double =
    (accuracy.takeIf { it.isFinite() && it > 0 } ?: 0.0).times(1.5).coerceIn(25.0, 75.0)

/** Paradas que aún no se han visitado, en orden. */
fun remainingStops(route: NavigationRoute, stops: List<GeoPoint>, distanceAlong: Double): List<GeoPoint> {
    var from = 0
    val remaining = ArrayList<GeoPoint>()
    for (stop in stops) {
        var best = from
        var bestDistance = Double.POSITIVE_INFINITY
        for (i in from until route.coordinates.size) {
            val distance = distanceMeters(stop, route.coordinates[i])
            if (distance < bestDistance - 1.0) {
                bestDistance = distance
                best = i
            }
        }
        from = best
        if (route.cumulative[best] > distanceAlong + 30.0) remaining.add(stop)
    }
    return remaining
}

fun getNavigationProgress(
    route: NavigationRoute,
    position: GeoPoint,
    heading: Double?,
    accuracy: Double,
    previousAlong: Double? = null,
): NavigationProgress {
    val match = matchRoute(route, position, accuracy, previousAlong)
    val bestIndex = match.index
    val bestDistance = match.distance
    val distanceAlong = match.distanceAlong
    val current = route.maneuvers.lastOrNull { it.beginDistance <= distanceAlong + 5.0 }
    val next = route.maneuvers.firstOrNull { it.type != 1 && it.beginDistance > distanceAlong + 2.0 }
    val remainingDistance = max(0.0, route.totalDistance - distanceAlong)
    val distanceToNext = if (next != null) max(0.0, next.beginDistance - distanceAlong) else remainingDistance

    var remainingTime = 0.0
    for (maneuver in route.maneuvers) {
        if (maneuver.endDistance <= distanceAlong) continue
        if (maneuver.beginDistance >= distanceAlong) {
            remainingTime += maneuver.timeSeconds
            continue
        }
        val span = max(1.0, maneuver.endDistance - maneuver.beginDistance)
        val used = (distanceAlong - maneuver.beginDistance).coerceIn(0.0, span)
        remainingTime += maneuver.timeSeconds * (1.0 - used / span)
    }
    if (remainingTime <= 0.0 && route.totalDistance > 0.0) {
        remainingTime = route.totalTimeSeconds * (remainingDistance / route.totalDistance)
    }
    val segmentHeading = if (bestIndex + 1 < route.coordinates.size) {
        bearingDegrees(route.coordinates[bestIndex], route.coordinates[bestIndex + 1])
    } else null
    val arrivalRadius = arrivalThreshold(accuracy)
    val arrived = remainingDistance <= arrivalRadius &&
        distanceMeters(position, route.coordinates.last()) <= arrivalRadius * 2
    return NavigationProgress(
        position = position,
        heading = heading ?: segmentHeading,
        distanceAlong = distanceAlong,
        distanceFromRoute = bestDistance,
        progress = (distanceAlong / route.totalDistance).coerceIn(0.0, 1.0),
        currentManeuver = current,
        nextManeuver = next,
        distanceToNext = distanceToNext,
        remainingDistance = remainingDistance,
        remainingTimeSeconds = remainingTime,
        arrived = arrived,
        nearestIndex = bestIndex,
        followingManeuver = next?.takeIf { it.chained }
            ?.let { route.maneuvers.getOrNull(route.maneuvers.indexOf(it) + 1) },
    )
}

fun deviationThreshold(accuracy: Double): Double = max(50.0, accuracy.coerceAtLeast(0.0) * 2.0)

fun isOffRoute(distanceFromRoute: Double, accuracy: Double): Boolean =
    distanceFromRoute > deviationThreshold(accuracy)

/** Orden de los avisos: después de uno no se da otro anterior. */
enum class VoiceStage { FAR, APPROACH, NOW }

/** Distancias de aviso en metros; [far] es nulo a pie. */
data class VoiceDistances(val far: Double?, val approach: Double, val now: Double)

private const val MOVING_SPEED_MPS = 0.5
private const val FAR_MIN_SPEED_MPS = 3.0
private const val FAR_GAP_M = 200.0

/**
 * Suaviza la velocidad del GPS. Parado en un semáforo conserva la última en
 * movimiento, para que los avisos no se retrasen al arrancar.
 */
fun smoothSpeed(previous: Double?, speed: Double?): Double? = when {
    speed == null || !speed.isFinite() || speed < MOVING_SPEED_MPS -> previous
    previous == null -> speed
    else -> previous * 0.6 + speed * 0.4
}

/**
 * Avisos 60 s, 20 s y 4 s antes (igual que en la web). Sin una velocidad fiable
 * se usan 1 km, 300 m y 30 m.
 */
fun voiceDistances(speedMps: Double?): VoiceDistances =
    if (speedMps == null) {
        VoiceDistances(1_000.0, 300.0, 30.0)
    } else {
        VoiceDistances(
            far = if (speedMps < FAR_MIN_SPEED_MPS) null else (speedMps * 60).coerceIn(1_000.0, 2_000.0),
            approach = (speedMps * 20).coerceIn(60.0, 600.0),
            now = (speedMps * 4).coerceIn(15.0, 120.0),
        )
    }

/** Aviso que toca a esta distancia, o nulo si todavía no toca ninguno. */
fun voiceStage(distanceMeters: Double, speedMps: Double? = null): VoiceStage? {
    if (!distanceMeters.isFinite() || distanceMeters < 0) return null
    val (far, approach, now) = voiceDistances(speedMps)
    return when {
        distanceMeters <= now -> VoiceStage.NOW
        distanceMeters <= approach -> VoiceStage.APPROACH
        far != null && distanceMeters <= far && distanceMeters > approach + FAR_GAP_M -> VoiceStage.FAR
        else -> null
    }
}

/** Frase con la distancia por delante: “En 300 metros, gira a la derecha…”. */
fun voicePrompt(distanceMeters: Double, instruction: String, stage: VoiceStage): String {
    val prefix = when {
        stage == VoiceStage.NOW -> Strings.tr("Ahora")
        distanceMeters < 975.0 -> {
            val step = if (distanceMeters < 100.0) 10 else 50
            Strings.trf("En {0} metros", max(10, Math.round(distanceMeters / step).toInt() * step))
        }
        distanceMeters < 1_050.0 -> Strings.tr("En 1 kilómetro")
        else -> Strings.trf("En {0} kilómetros", String.format(AppLocale.locale(), "%.1f", distanceMeters / 1_000.0))
    }
    return "$prefix, ${instruction.replaceFirstChar { it.lowercase() }}"
}

/** Devuelve un nombre de icono Material para la maniobra de Valhalla. */
fun maneuverIconName(type: Int): String = when (type) {
    2, 10, 18, 20, 23 -> "right"
    9, 38 -> "slight_right"
    11 -> "sharp_right"
    3, 15, 19, 21, 24 -> "left"
    16, 39 -> "slight_left"
    14 -> "sharp_left"
    12, 13 -> "uturn"
    26, 27 -> "roundabout"
    4, 5, 6 -> "destination"
    25 -> "merge"
    28, 29 -> "ferry"
    1, 7, 8, 17, 22 -> "straight"
    else -> "straight"
}
