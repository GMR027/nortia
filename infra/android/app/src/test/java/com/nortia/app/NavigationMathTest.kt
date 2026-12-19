package com.nortia.app

import com.nortia.app.data.GeoPoint
import com.nortia.app.data.NavigationRoute
import com.nortia.app.data.RouteManeuver
import com.nortia.app.data.RoutePlan
import com.nortia.app.data.buildNavigationRoute
import com.nortia.app.data.decodeValhallaShape
import com.nortia.app.data.deviationThreshold
import com.nortia.app.data.getNavigationProgress
import com.nortia.app.data.isOffRoute
import com.nortia.app.data.shouldAnnounce
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class NavigationMathTest {
    private val walkShape =
        "ypp`m@lv}kqEaEuEmMaNsGoGsIgIoToQ_VwRgXuSuZiU{Z_VsXcTe[}U{[uUut@{j@g^mXiTsOox@om@sw@gm@yY}To\\wVup@}f@yu@ok@gs@aj@gu@}k@ch@xw@u\\uX}t@mm@iu@cj@qh@fz@gh@xy@yh@tz@yg@by@kh@|y@mh@`z@eh@vy@kHjL"
    private val start = GeoPoint(24.142621, -110.312823)
    private val end = GeoPoint(24.162034, -110.308971)

    private fun tripPlan(): RoutePlan {
        val points = decodeValhallaShape(walkShape)
        return RoutePlan(
            coordinates = points,
            distanceMeters = 2938.0,
            durationSeconds = 1200,
            shape = walkShape,
            maneuvers = listOf(
                RouteManeuver(
                    id = "0-0-0",
                    type = 1,
                    instruction = "Camina por Isabel la Católica.",
                    verbal = "Camina por Isabel la Católica.",
                    beginIndex = 0,
                    endIndex = 8,
                    timeSeconds = 120.0,
                    streetName = "Isabel la Católica",
                ),
                RouteManeuver(
                    id = "0-1-8",
                    type = 10,
                    instruction = "Gira a la derecha en Malecón.",
                    verbal = "Gira a la derecha en Malecón.",
                    beginIndex = 8,
                    endIndex = 30,
                    timeSeconds = 600.0,
                    streetName = "Malecón",
                ),
                RouteManeuver(
                    id = "0-2-35",
                    type = 4,
                    instruction = "Has llegado a tu destino.",
                    verbal = "Has llegado a tu destino.",
                    beginIndex = 35,
                    endIndex = 35,
                    timeSeconds = 0.0,
                    streetName = null,
                ),
            ),
            mode = "walk",
            destination = "Malecón",
            destinationLat = end.lat,
            destinationLng = end.lng,
        )
    }

    @Test
    fun buildsRouteAndProgress() {
        val route = buildNavigationRoute(tripPlan())
        assertNotNull(route)
        route as NavigationRoute
        assertEquals(36, route.coordinates.size)
        assertTrue(route.totalDistance > 2000.0)
        val progress = getNavigationProgress(route, start, 45.0, 5.0)
        assertTrue(progress.progress < 0.05)
        assertEquals(1, progress.currentManeuver?.type)
        assertEquals(10, progress.nextManeuver?.type)
        assertTrue(progress.distanceToNext > 0)
        assertFalse(progress.arrived)
    }

    @Test
    fun detectsArrivalAndOffRoute() {
        val route = buildNavigationRoute(tripPlan())!!
        val arrived = getNavigationProgress(route, end, 45.0, 5.0)
        assertTrue(arrived.arrived)
        assertTrue(arrived.progress > 0.95)
        val off = getNavigationProgress(route, GeoPoint(start.lat + 0.01, start.lng), null, 5.0)
        assertTrue(off.distanceFromRoute > 500)
        assertTrue(isOffRoute(off.distanceFromRoute, 5.0))
    }

    @Test
    fun deviationAndAnnounceThresholds() {
        assertEquals(50.0, deviationThreshold(0.0), 0.001)
        assertEquals(60.0, deviationThreshold(30.0), 0.001)
        assertTrue(shouldAnnounce(300.0, false))
        assertFalse(shouldAnnounce(300.0, true))
        assertFalse(shouldAnnounce(10.0, false))
        assertFalse(shouldAnnounce(500.0, false))
    }
}
