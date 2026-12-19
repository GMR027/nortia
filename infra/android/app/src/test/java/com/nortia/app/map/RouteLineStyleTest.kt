package com.nortia.app.map

import com.nortia.app.data.BBox
import com.nortia.app.data.GeoPoint
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class RouteLineStyleTest {
    @Test
    fun metersPerPixelMatchesWebMercatorScale() {
        val equator = RouteLineStyle.metersPerScreenPixel(16.0, 0.0)
        assertEquals(1.194, equator, 0.002)
        val laPaz = RouteLineStyle.metersPerScreenPixel(16.0, 24.14)
        assertTrue(laPaz < equator)
        assertTrue(laPaz > 1.0)
    }

    @Test
    fun phaseAdvancesAndWrapsAtDashCycle() {
        val cycle = RouteLineStyle.DASH_LENGTH_PX + RouteLineStyle.DASH_GAP_PX
        assertEquals(0f, RouteLineStyle.phasePixels(0L), 0.001f)
        assertEquals(9f, RouteLineStyle.phasePixels(500L), 0.001f)
        val wrapped = RouteLineStyle.phasePixels(2000L)
        assertTrue(wrapped >= 0f && wrapped < cycle)
    }

    @Test
    fun buildsDashesAlongPolyline() {
        val polyline = RoutePolyline(
            listOf(
                GeoPoint(24.1400, -110.3200),
                GeoPoint(24.1500, -110.3200),
            ),
        )
        val json = buildRouteDashGeoJson(
            polyline = polyline,
            phaseMeters = 0.0,
            dashMeters = 100.0,
            gapMeters = 100.0,
            bounds = null,
        )
        val root = JSONObject(json)
        val features = root.getJSONArray("features")
        assertEquals(1, features.length())
        val geometry = features.getJSONObject(0).getJSONObject("geometry")
        assertEquals("MultiLineString", geometry.getString("type"))
        val lines = geometry.getJSONArray("coordinates")
        assertEquals(6, lines.length())
        val firstLine = lines.getJSONArray(0)
        assertEquals(-110.32, firstLine.getJSONArray(0).getDouble(0), 1e-9)
        assertEquals(24.14, firstLine.getJSONArray(0).getDouble(1), 1e-6)
        val second = firstLine.getJSONArray(1)
        val dashDegrees = second.getDouble(1) - firstLine.getJSONArray(0).getDouble(1)
        assertTrue(dashDegrees > 0.0008 && dashDegrees < 0.0010)
    }

    @Test
    fun shiftsDashPhaseForward() {
        val polyline = RoutePolyline(
            listOf(
                GeoPoint(24.1400, -110.3200),
                GeoPoint(24.1410, -110.3200),
            ),
        )
        val initial = JSONObject(
            buildRouteDashGeoJson(polyline, 0.0, 40.0, 40.0, null),
        ).getJSONArray("features")
            .getJSONObject(0)
            .getJSONObject("geometry")
            .getJSONArray("coordinates")
        val shifted = JSONObject(
            buildRouteDashGeoJson(polyline, 20.0, 40.0, 40.0, null),
        ).getJSONArray("features")
            .getJSONObject(0)
            .getJSONObject("geometry")
            .getJSONArray("coordinates")
        val initialLat = initial.getJSONArray(0).getJSONArray(0).getDouble(1)
        val shiftedLat = shifted.getJSONArray(0).getJSONArray(0).getDouble(1)
        assertTrue(shiftedLat > initialLat)
    }

    @Test
    fun clipsDashesToVisibleBounds() {
        val polyline = RoutePolyline(
            listOf(
                GeoPoint(24.1400, -110.3200),
                GeoPoint(24.1500, -110.3200),
            ),
        )
        val all = JSONObject(
            buildRouteDashGeoJson(polyline, 0.0, 100.0, 100.0, null),
        ).getJSONArray("features")
            .getJSONObject(0)
            .getJSONObject("geometry")
            .getJSONArray("coordinates")
        val clipped = JSONObject(
            buildRouteDashGeoJson(
                polyline,
                0.0,
                100.0,
                100.0,
                BBox(west = -110.321, south = 24.147, east = -110.319, north = 24.150),
            ),
        ).getJSONArray("features")
            .getJSONObject(0)
            .getJSONObject("geometry")
            .getJSONArray("coordinates")
        assertTrue(clipped.length() in 1 until all.length())
    }

    @Test
    fun emptyGeometryProducesNoDashes() {
        val polyline = RoutePolyline(listOf(GeoPoint(24.14, -110.32)))
        val json = buildRouteDashGeoJson(polyline, 0.0, 10.0, 10.0, null)
        val features = JSONObject(json).getJSONArray("features")
        assertEquals(0, features.length())
        assertFalse(json.contains("MultiLineString"))
    }
}
