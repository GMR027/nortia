package com.nortia.app.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Random
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max

/** Simula un recorrido con GPS a 1 Hz y pantalla a 60 Hz, con un giro de 90°. */
class NavigationMotionTest {
    private val turnPoint = GeoPoint(40.1645, -105.0800)
    private val route: NavigationRoute = run {
        val coords = listOf(GeoPoint(40.1600, -105.0800), turnPoint, GeoPoint(40.1645, -105.0050))
        val cumulative = ArrayList<Double>()
        var total = 0.0
        for (i in coords.indices) {
            if (i > 0) total += distanceMeters(coords[i - 1], coords[i])
            cumulative.add(total)
        }
        val turn = NavigationManeuver("m1", 10, "Gira", "Gira", 1, 2, cumulative[1], total, 300.0, null)
        NavigationRoute(coords, cumulative, total, 400.0, listOf(turn), "Destino", "car")
    }
    private val turnAt = route.cumulative[1]

    private class Sample(val timeMs: Long, val frame: NavigationFrame, val truth: Double)

    private fun speedAt(distance: Double): Double =
        if (abs(distance - turnAt) < 40.0) 6.0 else 14.0

    private fun NavigationMotion.fix(point: GeoPoint, heading: Double?, speed: Double?, timeMs: Long) =
        onFix(route, getNavigationProgress(route, point, heading, 5.0), point, heading, speed, 5.0, timeMs)

    private fun drive(seconds: Int): List<Sample> {
        val motion = NavigationMotion()
        val random = Random(7)
        val samples = ArrayList<Sample>()
        val truths = ArrayList<Double>()
        var truth = turnAt - 150.0
        for (tick in 0 until seconds * 60) {
            val now = 1_000_000L + tick * 1000L / 60
            truth += speedAt(truth) / 60.0
            truths.add(truth)
            if (tick % 60 == 18) {
                // La lectura llega 300 ms tarde y con unos metros de ruido.
                val measured = truths[tick - 18]
                val exact = routePointAt(route, measured)
                val noisy = GeoPoint(
                    exact.lat + random.nextGaussian() * 2.0 / 111_320.0,
                    exact.lng + random.nextGaussian() * 2.0 / (111_320.0 * cos(Math.toRadians(exact.lat))),
                )
                motion.fix(noisy, null, speedAt(measured), now - 300L)
            }
            motion.frame(now)?.let { samples.add(Sample(now, it, truth)) }
        }
        return samples
    }

    @Test
    fun movesContinuouslyThroughTheTurn() {
        val samples = drive(40)
        assertTrue(samples.size > 2_000)
        var maxStep = 0.0
        var maxCameraTurn = 0.0
        var maxZoomStep = 0.0
        var maxError = 0.0
        samples.zipWithNext { a, b ->
            maxStep = max(maxStep, distanceMeters(a.frame.vehicle, b.frame.vehicle))
            maxCameraTurn = max(maxCameraTurn, abs(shortestTurn(a.frame.cameraBearing, b.frame.cameraBearing)))
            maxZoomStep = max(maxZoomStep, abs(a.frame.zoom - b.frame.zoom))
            maxError = max(maxError, abs(b.frame.distanceAlong!! - b.truth))
            assertTrue("retrocede", b.frame.distanceAlong!! >= a.frame.distanceAlong!!)
        }
        println("paso máx. $maxStep m, giro máx. $maxCameraTurn °/cuadro, zoom $maxZoomStep, error $maxError m")
        // A 14 m/s un cuadro son 0.23 m; antes el auto saltaba 14 m de golpe.
        assertTrue("salto de $maxStep m", maxStep < 0.6)
        assertTrue("giro de $maxCameraTurn° en un cuadro", maxCameraTurn < 2.5)
        assertTrue("zoom $maxZoomStep", maxZoomStep < 0.02)
        assertTrue("error $maxError m", maxError < 12.0)
    }

    @Test
    fun cameraStartsTurningBeforeTheCornerAndEndsAfter() {
        val samples = drive(40)
        val atCorner = samples.first { it.frame.distanceAlong!! >= turnAt }.frame
        val turned = shortestTurn(0.0, atCorner.cameraBearing)
        println("giro acumulado en la esquina: $turned°")
        assertTrue("en la esquina lleva $turned°", turned in 10.0..75.0)
        assertEquals(0.0, shortestTurn(0.0, samples.first { it.frame.distanceAlong!! >= turnAt - 40 }.frame.cameraBearing), 1.0)
        assertEquals(90.0, samples.first { it.frame.distanceAlong!! >= turnAt + 60 }.frame.cameraBearing, 2.0)
    }

    @Test
    fun zoomsInAtTheManeuverAndBackOut() {
        assertEquals(NAVIGATION_BASE_ZOOM, navigationZoomAt(route, turnAt - 300.0), 0.001)
        assertTrue(navigationZoomAt(route, turnAt) > NAVIGATION_BASE_ZOOM + 0.6)
        assertEquals(NAVIGATION_BASE_ZOOM, navigationZoomAt(route, turnAt + 200.0), 0.001)
    }

    @Test
    fun stopsPredictingWithoutGpsAndIgnoresNoiseWhenStopped() {
        val motion = NavigationMotion()
        motion.fix(routePointAt(route, 100.0), null, 10.0, 0L)
        motion.frame(1L)
        var last = 0.0
        for (t in 17L..10_000L step 16L) last = motion.frame(t)!!.distanceAlong!!
        assertTrue("avanzó hasta $last", last in 115.0..120.0)

        val parked = NavigationMotion()
        parked.fix(routePointAt(route, 100.0), null, 0.0, 0L)
        val start = parked.frame(1L)!!.distanceAlong!!
        parked.fix(routePointAt(route, 103.0), null, 0.2, 1_000L)
        for (t in 17L..1_900L step 16L) last = parked.frame(t)!!.distanceAlong!!
        assertEquals(start, last, 0.001)
    }

    @Test
    fun leavesTheRouteSmoothlyOnAnotherStreet() {
        val motion = NavigationMotion()
        // Sigue de frente en la esquina en lugar de girar.
        val metersPerLat = 111_195.0
        var previous: GeoPoint? = null
        var maxStep = 0.0
        var last: NavigationFrame? = null
        for (tick in 0 until 60 * 20) {
            val now = 1_000L + tick * 1000L / 60
            val meters = -100.0 + tick / 60.0 * 12.0
            if (tick % 60 == 0) {
                motion.fix(GeoPoint(turnPoint.lat + meters / metersPerLat, turnPoint.lng), 0.0, 12.0, now)
            }
            val frame = motion.frame(now)!!
            previous?.let { maxStep = max(maxStep, distanceMeters(it, frame.vehicle)) }
            previous = frame.vehicle
            last = frame
        }
        println("paso máx. al salir de la ruta: $maxStep m")
        assertNull(last!!.distanceAlong)
        assertTrue("salto de $maxStep m", maxStep < 2.5)
        assertEquals(0.0, shortestTurn(0.0, last.cameraBearing), 1.0)
    }

    @Test
    fun cameraGlidesBackAfterTheUserMovesTheMap() {
        val motion = NavigationMotion()
        motion.fix(routePointAt(route, 100.0), null, 0.0, 0L)
        val vehicle = motion.frame(1L)!!.vehicle
        val moved = GeoPoint(vehicle.lat + 0.002, vehicle.lng)
        motion.resumeCameraFrom(moved, 40.0, 14.0)
        val first = motion.frame(17L)!!
        assertTrue(distanceMeters(first.cameraTarget, moved) < 15.0)
        assertTrue(first.zoom < 14.2)
        var last = first
        for (t in 33L..5_000L step 16L) last = motion.frame(t)!!
        assertTrue(distanceMeters(last.cameraTarget, last.vehicle) < 0.5)
        assertEquals(0.0, shortestTurn(0.0, last.cameraBearing), 0.5)
    }

    @Test
    fun reducedMotionJumpsToEachFix() {
        val motion = NavigationMotion()
        assertNull(motion.frame(0L, reduceMotion = true))
        motion.fix(routePointAt(route, 100.0), null, 10.0, 0L)
        assertEquals(100.0, motion.frame(500L, reduceMotion = true)!!.distanceAlong!!, 0.5)
        motion.fix(routePointAt(route, 110.0), null, 10.0, 1_000L)
        assertNotNull(motion.frame(1_010L, reduceMotion = true))
        assertEquals(110.0, motion.frame(1_500L, reduceMotion = true)!!.distanceAlong!!, 0.5)
    }
}
