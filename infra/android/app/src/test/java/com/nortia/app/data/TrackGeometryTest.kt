package com.nortia.app.data

import org.json.JSONArray
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class TrackGeometryTest {
    @Test
    fun ascentIgnoresNoiseBelowThreshold() {
        val profile = listOf(
            TrackElevationPoint(-110.0, 24.0, 100.0, 0.0),
            TrackElevationPoint(-110.0, 24.001, 100.8, 100.0),
            TrackElevationPoint(-110.0, 24.002, 101.3, 200.0),
            TrackElevationPoint(-110.0, 24.003, 108.4, 300.0),
            TrackElevationPoint(-110.0, 24.004, 105.0, 400.0),
            TrackElevationPoint(-110.0, 24.005, 106.0, 500.0),
            TrackElevationPoint(-110.0, 24.006, 112.0, 600.0),
        )
        assertEquals(15.4, ascentMeters(profile), 0.01)
    }

    @Test
    fun elevationProfileJsonRoundTrip() {
        val profile = listOf(
            TrackElevationPoint(-110.3128, 24.1426, 12.34, 0.0, "2026-01-01T00:00:00Z"),
            TrackElevationPoint(-110.3118, 24.1436, null, 150.5),
        )
        val json = elevationProfileJson(profile)
        val parsed = parseElevationProfile(json)
        assertEquals(2, parsed.size)
        assertEquals(12.34, parsed[0].ele ?: 0.0, 0.001)
        assertEquals("2026-01-01T00:00:00Z", parsed[0].t)
        assertEquals(150.5, parsed[1].d, 0.001)
        assertEquals(null, parsed[1].ele)
        assertTrue(parseElevationProfile(JSONArray("[{\"bad\":true}]")).isEmpty())
    }

    @Test
    fun ewktFormatUsesLngLat() {
        val ewkt = trackEwkt(listOf(GeoPoint(24.1426, -110.3128), GeoPoint(24.1436, -110.3118)))
        assertEquals("SRID=4326;LINESTRING(-110.312800 24.142600,-110.311800 24.143600)", ewkt)
    }

    @Test
    fun waypointsJsonRoundTripAndRouteStops() {
        val waypoints = listOf(
            TrackWaypoint(24.1428, -110.3126, "Mirador", "2026-01-01T00:00:00Z"),
            TrackWaypoint(24.1432, -110.3130, null, null),
        )
        val parsed = parseWaypoints(waypointsJson(waypoints))
        assertEquals(2, parsed.size)
        assertEquals("Mirador", parsed[0].label)
        assertEquals("2026-01-01T00:00:00Z", parsed[0].recordedAt)
        assertEquals(null, parsed[1].label)

        val track = Track(
            id = "t", userId = "u", name = "Ruta", mode = "walk",
            startedAt = "2026-01-01T00:00:00Z", endedAt = null,
            distanceM = 300.0, ascentM = 0.0, durationS = 60,
            points = listOf(
                GeoPoint(24.1426, -110.3128),
                GeoPoint(24.1430, -110.3127),
                GeoPoint(24.1434, -110.3126),
                GeoPoint(24.1438, -110.3125),
            ),
            elevationProfile = emptyList(),
            createdAt = "2026-01-01T00:00:00Z",
            waypoints = listOf(
                TrackWaypoint(24.1426, -110.3128, "Inicio"),
                TrackWaypoint(24.1430, -110.3127, "Parada 1"),
                TrackWaypoint(24.1434, -110.3126, "Parada 2"),
                TrackWaypoint(24.1438, -110.3125, "Fin"),
            ),
        )
        val stops = trackRouteStops(track, 1)
        assertTrue(stops != null)
        assertEquals(1, stops!!.stops.size)
        assertEquals(24.1426, stops.origin.lat, 0.0001)
        assertEquals(24.1438, stops.destination.lat, 0.0001)
        assertEquals(4, trackPoints(track).size)
    }

    @Test
    fun distanceFromMeters() {
        val d = distanceMeters(GeoPoint(24.1426, -110.3128), GeoPoint(24.1436, -110.3128))
        assertTrue(d in 105.0..118.0)
        assertEquals("111 m", formatDistance(111.0))
        assertEquals("1.5 km", formatDistance(1500.0))
    }
}
