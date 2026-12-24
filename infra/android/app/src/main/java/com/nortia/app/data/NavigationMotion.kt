package com.nortia.app.data

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/** Pose del vehículo y de la cámara para un cuadro de la navegación. */
data class NavigationFrame(
    val vehicle: GeoPoint,
    val vehicleBearing: Double,
    val cameraTarget: GeoPoint,
    val cameraBearing: Double,
    val zoom: Double,
    /** Distancia recorrida mostrada; null cuando el vehículo va fuera de la ruta. */
    val distanceAlong: Double?,
)

/** Punto de la ruta a una distancia dada desde el inicio. */
fun routePointAt(route: NavigationRoute, distance: Double): GeoPoint {
    val coordinates = route.coordinates
    val target = distance.coerceIn(0.0, route.cumulative.last())
    var low = 0
    var high = coordinates.size - 1
    while (low < high) {
        val middle = (low + high) / 2
        if (route.cumulative[middle] < target) low = middle + 1 else high = middle
    }
    if (low == 0) return coordinates[0]
    val from = route.cumulative[low - 1]
    val span = route.cumulative[low] - from
    val t = if (span > 0.0) (target - from) / span else 0.0
    val a = coordinates[low - 1]
    val b = coordinates[low]
    return GeoPoint(a.lat + (b.lat - a.lat) * t, a.lng + (b.lng - a.lng) * t)
}

/**
 * Rumbo entre un punto un poco atrás y otro un poco adelante. Al cruzar una
 * esquina cambia de forma continua: empieza antes del giro y termina después.
 */
fun routeBearingAround(
    route: NavigationRoute,
    distance: Double,
    behindMeters: Double,
    aheadMeters: Double,
): Double? {
    val from = routePointAt(route, distance - behindMeters)
    val to = routePointAt(route, distance + aheadMeters)
    return if (distanceMeters(from, to) < 2.0) null else bearingDegrees(from, to)
}

/** Zoom de seguimiento: se acerca al llegar a una maniobra y se aleja al salir. */
fun navigationZoomAt(route: NavigationRoute, distance: Double): Double {
    var closeness = 0.0
    for (maneuver in route.maneuvers) {
        if (!Maneuver2DEngine.isRenderableManeuver(maneuver.type)) continue
        val ahead = maneuver.beginDistance - distance
        val value = if (ahead >= 0.0) {
            smoothStep((ZOOM_APPROACH_M - ahead) / (ZOOM_APPROACH_M - ZOOM_CLOSE_M))
        } else {
            1.0 - smoothStep((-ahead - ZOOM_HOLD_M) / ZOOM_RELEASE_M)
        }
        closeness = max(closeness, value)
    }
    return NAVIGATION_BASE_ZOOM + MANEUVER_ZOOM_BOOST * closeness
}

/** Diferencia angular con signo por el camino más corto, en -180..180. */
fun shortestTurn(from: Double, to: Double): Double =
    ((to - from) % 360.0 + 540.0) % 360.0 - 180.0

const val NAVIGATION_BASE_ZOOM = 16.5
private const val MANEUVER_ZOOM_BOOST = 0.7
private const val ZOOM_APPROACH_M = 220.0
private const val ZOOM_CLOSE_M = 70.0
private const val ZOOM_HOLD_M = 25.0
private const val ZOOM_RELEASE_M = 120.0

private fun smoothStep(value: Double): Double {
    val t = value.coerceIn(0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)
}

/**
 * Convierte las lecturas del GPS (una por segundo) en un movimiento continuo.
 *
 * Sobre la ruta, el vehículo avanza por la línea estimando su posición con la
 * velocidad, durante un máximo de [MAX_PREDICTION_MS]. Si se sale de la ruta
 * sigue la posición real del GPS. Es solo presentación: la distancia, la voz y
 * el recálculo usan siempre la lectura real.
 */
class NavigationMotion {
    private var route: NavigationRoute? = null
    private var onRoute = false
    private var fixPoint = GeoPoint(0.0, 0.0)
    private var fixDistance = 0.0
    private var fixTimeMs = 0L
    private var speed = 0.0
    private var course: Double? = null
    private var hasFix = false

    private var distance = 0.0
    private var freePoint = GeoPoint(0.0, 0.0)
    private var vehicleBearing = 0.0
    private var cameraBearing = 0.0
    private var zoom = NAVIGATION_BASE_ZOOM
    private var lastFrameMs = 0L
    private var lastVehicle: GeoPoint? = null

    // Los saltos (salir de la ruta, ruta nueva, volver de mover el mapa) se
    // guardan como un desfase que se desvanece, en vez de mostrarse de golpe.
    private var vehicleOffset = GeoPoint(0.0, 0.0)
    private var cameraOffset = GeoPoint(0.0, 0.0)

    fun onFix(
        route: NavigationRoute,
        progress: NavigationProgress,
        point: GeoPoint,
        heading: Double?,
        speedMps: Double?,
        accuracy: Double,
        fixTimeMs: Long,
    ) {
        val course = heading?.takeIf { it.isFinite() }
        val measuredSpeed = speedMps?.takeIf { it.isFinite() && it >= 0.0 }
            ?: derivedSpeed(route, progress.distanceAlong, fixTimeMs)
        val newSpeed = if (measuredSpeed < STOPPED_SPEED) 0.0 else min(measuredSpeed, MAX_SPEED)
        val newOnRoute = !leavesRoute(route, progress, course, newSpeed, accuracy)
        val stillFree = hasFix && !onRoute && !newOnRoute
        val sameTrack = hasFix && this.route === route && onRoute && newOnRoute

        this.route = route
        this.course = course ?: this.course
        this.fixPoint = point
        this.fixDistance = progress.distanceAlong
        this.fixTimeMs = fixTimeMs
        this.speed = newSpeed
        this.onRoute = newOnRoute

        val now = max(lastFrameMs, fixTimeMs)
        val error = predictedDistance(now) - distance
        val lostTrack = !sameTrack || error > MAX_CATCH_UP_M || error < -MAX_WAIT_M
        // Fuera de la ruta la posición libre ya se corrige sola en cada cuadro.
        if (lostTrack && !stillFree) reanchor(now)
        hasFix = true
    }

    /** Tras mover el mapa con el dedo, la cámara vuelve desde donde quedó. */
    fun resumeCameraFrom(target: GeoPoint, bearing: Double, zoom: Double) {
        val vehicle = lastVehicle ?: return
        cameraOffset = GeoPoint(target.lat - vehicle.lat, target.lng - vehicle.lng)
        cameraBearing = normalize(bearing)
        this.zoom = zoom
    }

    fun frame(nowMs: Long, reduceMotion: Boolean = false): NavigationFrame? {
        val route = route ?: return null
        if (!hasFix) return null
        val first = lastFrameMs == 0L
        val elapsed = nowMs - lastFrameMs
        // Primera imagen, app que vuelve de segundo plano o animaciones reducidas.
        val jump = first || reduceMotion || elapsed > LONG_PAUSE_MS
        val dt = if (jump) 0.0 else elapsed.coerceAtLeast(0L) / 1000.0
        lastFrameMs = nowMs

        if (jump) {
            distance = if (reduceMotion) fixDistance else predictedDistance(nowMs)
            freePoint = if (reduceMotion) fixPoint else predictedPoint(nowMs)
            vehicleOffset = GeoPoint(0.0, 0.0)
            cameraOffset = GeoPoint(0.0, 0.0)
        } else {
            advance(nowMs, dt, route)
            vehicleOffset = decay(vehicleOffset, dt, OFFSET_SECONDS)
            cameraOffset = decay(cameraOffset, dt, OFFSET_SECONDS)
        }

        val base = if (onRoute) routePointAt(route, distance) else freePoint
        val vehicle = GeoPoint(base.lat + vehicleOffset.lat, base.lng + vehicleOffset.lng)
        lastVehicle = vehicle

        val moving = speed > 0.0
        val wantedVehicle = if (onRoute) routeBearingAround(route, distance, 4.0, 6.0) else course.takeIf { moving }
        val wantedCamera = if (onRoute) {
            routeBearingAround(
                route,
                distance,
                behindMeters = (speed * 0.6).coerceIn(6.0, 15.0),
                aheadMeters = (speed * 1.2).coerceIn(12.0, 30.0),
            )
        } else {
            wantedVehicle
        }
        val wantedZoom = if (onRoute) navigationZoomAt(route, distance) else NAVIGATION_BASE_ZOOM
        if (jump) {
            vehicleBearing = wantedVehicle ?: vehicleBearing
            cameraBearing = wantedCamera ?: cameraBearing
            zoom = wantedZoom
        } else {
            wantedVehicle?.let { vehicleBearing = turn(vehicleBearing, it, dt, VEHICLE_TURN_SECONDS) }
            wantedCamera?.let { cameraBearing = turn(cameraBearing, it, dt, CAMERA_TURN_SECONDS) }
            zoom += (wantedZoom - zoom) * blend(dt, ZOOM_SECONDS)
        }

        return NavigationFrame(
            vehicle = vehicle,
            vehicleBearing = vehicleBearing,
            cameraTarget = GeoPoint(vehicle.lat + cameraOffset.lat, vehicle.lng + cameraOffset.lng),
            cameraBearing = cameraBearing,
            zoom = zoom,
            distanceAlong = if (onRoute) distance else null,
        )
    }

    private fun advance(nowMs: Long, dt: Double, route: NavigationRoute) {
        if (onRoute) {
            val error = predictedDistance(nowMs) - distance
            // Detenido, el ruido del GPS no debe mover el auto.
            if (speed == 0.0 && error < STOPPED_DEADBAND_M) return
            val predicting = nowMs - fixTimeMs < MAX_PREDICTION_MS
            // Nunca retrocede: si se adelantó, espera a que la lectura lo alcance.
            val velocity = ((if (predicting) speed else 0.0) + error * CATCH_UP_PER_SECOND)
                .coerceIn(0.0, speed * 2.0 + 15.0)
            distance = (distance + velocity * dt).coerceIn(0.0, route.totalDistance)
        } else {
            val target = predictedPoint(nowMs)
            val t = blend(dt, FREE_SECONDS)
            freePoint = GeoPoint(
                freePoint.lat + (target.lat - freePoint.lat) * t,
                freePoint.lng + (target.lng - freePoint.lng) * t,
            )
        }
    }

    /** Coloca el vehículo en la nueva lectura conservando lo que se ve en pantalla. */
    private fun reanchor(nowMs: Long) {
        distance = predictedDistance(nowMs)
        freePoint = predictedPoint(nowMs)
        val previous = lastVehicle ?: return
        val base = if (onRoute) routePointAt(route ?: return, distance) else freePoint
        vehicleOffset = if (distanceMeters(previous, base) <= MAX_GLIDE_M) {
            GeoPoint(previous.lat - base.lat, previous.lng - base.lng)
        } else {
            GeoPoint(0.0, 0.0)
        }
    }

    private fun leavesRoute(
        route: NavigationRoute,
        progress: NavigationProgress,
        course: Double?,
        speed: Double,
        accuracy: Double,
    ): Boolean {
        if (isOffRoute(progress.distanceFromRoute, accuracy)) return true
        if (course == null || speed < 3.0) return false
        // Otra calle: ya se ve lejos de la línea y avanza en otra dirección.
        if (progress.distanceFromRoute < max(20.0, accuracy)) return false
        val routeCourse = routeBearingAround(route, progress.distanceAlong, 10.0, 10.0) ?: return false
        return angleDifference(course, routeCourse) > 50.0
    }

    private fun derivedSpeed(route: NavigationRoute, newDistance: Double, timeMs: Long): Double {
        val seconds = (timeMs - fixTimeMs) / 1000.0
        if (!hasFix || this.route !== route || seconds !in 0.2..5.0) return 0.0
        return max(0.0, (newDistance - fixDistance) / seconds)
    }

    private fun predictionSeconds(nowMs: Long): Double =
        (nowMs - fixTimeMs).coerceIn(0L, MAX_PREDICTION_MS) / 1000.0

    private fun predictedDistance(nowMs: Long): Double =
        (fixDistance + speed * predictionSeconds(nowMs)).coerceIn(0.0, route?.totalDistance ?: fixDistance)

    private fun predictedPoint(nowMs: Long): GeoPoint {
        val bearing = (course ?: return fixPoint) * PI / 180.0
        val meters = speed * predictionSeconds(nowMs)
        val metersPerDegree = 111_320.0
        return GeoPoint(
            fixPoint.lat + meters * cos(bearing) / metersPerDegree,
            fixPoint.lng + meters * sin(bearing) / (metersPerDegree * cos(fixPoint.lat * PI / 180.0)),
        )
    }

    private fun turn(from: Double, to: Double, dt: Double, seconds: Double): Double =
        normalize(from + shortestTurn(from, to) * blend(dt, seconds))

    private fun decay(offset: GeoPoint, dt: Double, seconds: Double): GeoPoint {
        val keep = 1.0 - blend(dt, seconds)
        val lat = offset.lat * keep
        val lng = offset.lng * keep
        return if (abs(lat) < 1e-8 && abs(lng) < 1e-8) GeoPoint(0.0, 0.0) else GeoPoint(lat, lng)
    }

    private fun blend(dt: Double, seconds: Double): Double = 1.0 - exp(-dt / seconds)

    private fun normalize(degrees: Double): Double = ((degrees % 360.0) + 360.0) % 360.0

    private companion object {
        const val MAX_PREDICTION_MS = 1_800L
        const val LONG_PAUSE_MS = 2_000L
        const val STOPPED_SPEED = 0.6
        const val STOPPED_DEADBAND_M = 4.0
        const val MAX_SPEED = 70.0
        const val CATCH_UP_PER_SECOND = 1.5
        const val MAX_CATCH_UP_M = 60.0
        const val MAX_WAIT_M = 15.0
        const val MAX_GLIDE_M = 250.0
        const val OFFSET_SECONDS = 0.5
        const val FREE_SECONDS = 0.3
        const val VEHICLE_TURN_SECONDS = 0.12
        const val CAMERA_TURN_SECONDS = 0.35
        const val ZOOM_SECONDS = 0.6
    }
}
