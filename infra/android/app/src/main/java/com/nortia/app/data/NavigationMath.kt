package com.nortia.app.data

import com.nortia.app.i18n.Strings

import kotlin.math.max
import kotlin.math.min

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

fun getNavigationProgress(
    route: NavigationRoute,
    position: GeoPoint,
    heading: Double?,
    accuracy: Double,
): NavigationProgress {
    var bestIndex = 0
    var bestT = 0.0
    var bestDistance = Double.POSITIVE_INFINITY
    for (i in 0 until route.coordinates.size - 1) {
        val projection = projectOnSegment(position, route.coordinates[i], route.coordinates[i + 1])
        if (projection.distance < bestDistance) {
            bestDistance = projection.distance
            bestIndex = i
            bestT = projection.t
        }
    }
    val from = route.cumulative[bestIndex]
    val to = route.cumulative[min(bestIndex + 1, route.cumulative.size - 1)]
    val distanceAlong = (from + (to - from) * bestT).coerceIn(0.0, route.totalDistance)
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
        arrived = remainingDistance <= 20.0,
        nearestIndex = bestIndex,
    )
}

/**
 * Rumbo para cámara y marcador durante la navegación. Sobre la ruta usa la
 * dirección del segmento de ruta (estable y alineada con la calle); fuera de
 * ruta recurre al rumbo GPS o al último rumbo conocido.
 */
fun navigationHeading(
    route: NavigationRoute,
    progress: NavigationProgress,
    gpsHeading: Double?,
    accuracy: Double,
): Double {
    val onRoute = !isOffRoute(progress.distanceFromRoute, accuracy)
    val index = progress.nearestIndex
    val routeHeading = if (onRoute && index >= 0 && index + 1 < route.coordinates.size) {
        bearingDegrees(route.coordinates[index], route.coordinates[index + 1])
    } else {
        null
    }
    val candidate = routeHeading
        ?: gpsHeading?.takeIf { it.isFinite() }
        ?: progress.heading?.takeIf { it.isFinite() }
        ?: 0.0
    return ((candidate % 360.0) + 360.0) % 360.0
}

fun deviationThreshold(accuracy: Double): Double = max(50.0, accuracy.coerceAtLeast(0.0) * 2.0)

fun isOffRoute(distanceFromRoute: Double, accuracy: Double): Boolean =
    distanceFromRoute > deviationThreshold(accuracy)

fun shouldAnnounce(distanceMeters: Double, alreadyAnnounced: Boolean): Boolean =
    !alreadyAnnounced && distanceMeters <= 400.0 && distanceMeters > 15.0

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
