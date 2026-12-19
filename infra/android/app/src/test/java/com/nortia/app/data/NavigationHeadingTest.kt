package com.nortia.app.data

import org.junit.Assert.assertEquals
import org.junit.Test

class NavigationHeadingTest {
    private fun route(): NavigationRoute {
        val coordinates = listOf(
            GeoPoint(24.1420, -110.3200),
            GeoPoint(24.1420, -110.3100),
            GeoPoint(24.1520, -110.3100),
        )
        val cumulative = ArrayList<Double>()
        var total = 0.0
        for (i in coordinates.indices) {
            if (i > 0) total += distanceMeters(coordinates[i - 1], coordinates[i])
            cumulative.add(total)
        }
        return NavigationRoute(
            coordinates = coordinates,
            cumulative = cumulative,
            totalDistance = total,
            totalTimeSeconds = 120.0,
            maneuvers = emptyList(),
            destination = "Destino",
            mode = "car",
        )
    }

    private fun progress(
        nearestIndex: Int = 0,
        distanceFromRoute: Double = 2.0,
        heading: Double? = null,
    ) = NavigationProgress(
        position = GeoPoint(24.1420, -110.3150),
        heading = heading,
        distanceAlong = 100.0,
        distanceFromRoute = distanceFromRoute,
        progress = 0.1,
        currentManeuver = null,
        nextManeuver = null,
        distanceToNext = 0.0,
        remainingDistance = 900.0,
        remainingTimeSeconds = 80.0,
        arrived = false,
        nearestIndex = nearestIndex,
    )

    @Test
    fun onRouteUsesRouteSegmentHeadingInsteadOfNoisyGps() {
        val route = route()
        val expected = bearingDegrees(route.coordinates[0], route.coordinates[1])
        val result = navigationHeading(route, progress(nearestIndex = 0), gpsHeading = 180.0, accuracy = 10.0)
        assertEquals(expected, result, 0.01)
    }

    @Test
    fun offRouteFallsBackToGpsHeading() {
        val route = route()
        val result = navigationHeading(
            route,
            progress(nearestIndex = 0, distanceFromRoute = 150.0),
            gpsHeading = 270.0,
            accuracy = 10.0,
        )
        assertEquals(270.0, result, 0.01)
    }

    @Test
    fun normalizesAnglesAndFallsBackSafely() {
        val route = route()
        val normalized = navigationHeading(
            route,
            progress(nearestIndex = 0, distanceFromRoute = 150.0),
            gpsHeading = -90.0,
            accuracy = 10.0,
        )
        assertEquals(270.0, normalized, 0.01)

        val fallback = navigationHeading(
            route,
            progress(nearestIndex = 0, distanceFromRoute = 150.0, heading = 400.0),
            gpsHeading = null,
            accuracy = 10.0,
        )
        assertEquals(40.0, fallback, 0.01)

        val zero = navigationHeading(
            route,
            progress(nearestIndex = 0, distanceFromRoute = 150.0, heading = null),
            gpsHeading = null,
            accuracy = 10.0,
        )
        assertEquals(0.0, zero, 0.01)
    }

    @Test
    fun poiIconNamesMatchWebAssets() {
        assertEquals("shopping-cart", PoiIcons.normalize("cart"))
        assertEquals("square-parking", PoiIcons.normalize("parking"))
        assertEquals("fuel", PoiIcons.normalize("fuel"))
        assertEquals("map-pin", PoiIcons.normalize("unknown-icon"))
    }
}
