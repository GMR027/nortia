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
    fun distanceFromMeters() {
        val d = distanceMeters(GeoPoint(24.1426, -110.3128), GeoPoint(24.1436, -110.3128))
        assertTrue(d in 105.0..118.0)
        assertEquals("111 m", formatDistance(111.0))
        assertEquals("1.5 km", formatDistance(1500.0))
    }
}
