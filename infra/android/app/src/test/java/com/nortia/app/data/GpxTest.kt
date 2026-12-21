package com.nortia.app.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class GpxTest {
    private fun sampleTrack() = Track(
        id = "t1",
        userId = "u1",
        name = "Ruta & Prueba",
        mode = "bike",
        startedAt = "2026-12-18T10:00:00Z",
        endedAt = "2026-12-18T10:10:00Z",
        distanceM = 222.0,
        ascentM = 12.0,
        durationS = 600,
        points = listOf(
            GeoPoint(24.1426, -110.3128),
            GeoPoint(24.1436, -110.3128),
            GeoPoint(24.1446, -110.3138),
        ),
        elevationProfile = listOf(
            TrackElevationPoint(-110.3128, 24.1426, 10.0, 0.0, "2026-12-18T10:00:00Z"),
            TrackElevationPoint(-110.3128, 24.1436, 15.0, 111.1, "2026-12-18T10:05:00Z"),
            TrackElevationPoint(-110.3138, 24.1446, 22.0, 268.0, "2026-12-18T10:10:00Z"),
        ),
        createdAt = "2026-12-18T10:10:00Z",
    )

    @Test
    fun exportYParseRoundTrip() {
        val xml = exportGpx(sampleTrack())
        assertTrue(xml.contains("<gpx version=\"1.1\""))
        assertTrue(xml.contains("<trkpt lat=\"24.1426\" lon=\"-110.3128\">"))
        assertTrue(xml.contains("<ele>15.0</ele>"))
        assertTrue(xml.contains("<type>cycling</type>"))
        assertTrue(xml.contains("Ruta &amp; Prueba"))

        val imported = parseGpx(xml, "archivo.gpx")
        assertEquals("Ruta & Prueba", imported.name)
        assertEquals("bike", imported.mode)
        assertEquals(3, imported.pointCount)
        assertEquals(3, imported.recorded.points.size)
        assertEquals(22.0, imported.recorded.elevationProfile.last().ele ?: 0.0, 0.001)
        assertEquals(600, imported.recorded.durationS)
        assertTrue(imported.recorded.distanceM > 200.0)
        assertEquals(12.0, imported.recorded.ascentM, 0.5)
    }

    @Test
    fun exportAndParseWaypointsSummary() {
        val track = sampleTrack().copy(
            waypoints = listOf(
                TrackWaypoint(24.1428, -110.3126, "Mirador", "2026-12-18T10:02:00Z"),
                TrackWaypoint(24.1432, -110.3130, null, null),
            ),
        )
        val xml = exportGpx(track)
        assertTrue(xml.contains("<wpt lat=\"24.1428\" lon=\"-110.3126\">"))
        assertTrue(xml.contains("<name>Mirador</name>"))
        val imported = parseGpx(xml, "con-puntos.gpx")
        assertEquals(2, imported.waypoints.size)
        assertEquals("Mirador", imported.waypoints[0].label)
        assertEquals("2026-12-18T10:02:00Z", imported.waypoints[0].recordedAt)
        assertEquals(2, imported.recorded.waypoints.size)
    }

    @Test
    fun parseSupportsMultipleSegmentsWithoutAddingJump() {
        val gpx = """
            <?xml version="1.0"?>
            <gpx version="1.1" creator="test">
              <trk><name>Dos tramos</name><type>truck</type>
                <trkseg>
                  <trkpt lat="24.10" lon="-110.30"><ele>100</ele><time>2026-01-01T00:00:00Z</time></trkpt>
                  <trkpt lat="24.101" lon="-110.30"><time>2026-01-01T00:01:00Z</time></trkpt>
                </trkseg>
                <trkseg>
                  <trkpt lat="24.20" lon="-110.30"><ele>110</ele><time>2026-01-01T00:05:00Z</time></trkpt>
                  <trkpt lat="24.201" lon="-110.30"><time>2026-01-01T00:06:00Z</time></trkpt>
                </trkseg>
              </trk>
            </gpx>
        """.trimIndent()
        val imported = parseGpx(gpx)
        assertEquals("Dos tramos", imported.name)
        assertEquals("truck", imported.mode)
        assertEquals(4, imported.pointCount)
        assertTrue("Distancia inesperada: ${imported.recorded.distanceM}", imported.recorded.distanceM < 1000.0)
        assertEquals(360, imported.recorded.durationS)
    }

    @Test
    fun rejectsInvalidOrEmptyGpx() {
        try {
            parseGpx("no es xml")
            throw AssertionError("Debió fallar")
        } catch (e: GpxException) {
            assertNotNull(e.message)
            assertTrue(e.message!!.contains("no es válido"))
        }
        try {
            parseGpx("<gpx><trk><trkseg><trkpt lat=\"24\" lon=\"-110\"/></trkseg></trk></gpx>")
            throw AssertionError("Debió fallar")
        } catch (e: GpxException) {
            assertTrue(e.message!!.contains("puntos suficientes"))
        }
    }

    @Test
    fun modeMappingMatchesWeb() {
        assertEquals("walk", modeFromGpxType("hiking"))
        assertEquals("bike", modeFromGpxType("cycling"))
        assertEquals("ebike", modeFromGpxType("e-bike"))
        assertEquals("truck", modeFromGpxType("truck"))
        assertEquals("car", modeFromGpxType("driving"))
        assertEquals("walking", gpxTypeForMode("walk"))
        assertEquals("cycling", gpxTypeForMode("bike"))
        assertEquals("driving", gpxTypeForMode("car"))
        assertEquals("recorrido.gpx", gpxFileName("  recorrido  "))
        assertFalse(gpxFileName("a/b:c").contains("/"))
    }
}
