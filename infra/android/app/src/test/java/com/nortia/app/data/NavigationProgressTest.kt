package com.nortia.app.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class NavigationProgressTest {
    private val lat = 24.14
    private val lng = -110.31
    private val meter = 1 / 111_195.0

    private fun at(north: Double, east: Double) =
        GeoPoint(lat + north * meter, lng + east * meter / Math.cos(Math.toRadians(lat)))

    private fun route(vararg points: GeoPoint, via: List<GeoPoint> = emptyList()): NavigationRoute =
        buildNavigationRoute(
            RoutePlan(points.toList(), 0.0, 600, "", emptyList(), "car", "Casa", points.last().lat, points.last().lng, via),
        )!!

    private val loop = route(at(0.0, 0.0), at(500.0, 0.0), at(500.0, 500.0), at(0.0, 500.0), at(0.0, 0.0))
    private val outAndBack = route(at(0.0, 0.0), at(1_000.0, 0.0), at(0.0, 0.0))

    @Test
    fun `una ruta circular no llega al empezar`() {
        val start = getNavigationProgress(loop, at(1.0, 0.0), null, 8.0)
        assertTrue(start.distanceAlong < 30)
        assertFalse(start.arrived)
    }

    @Test
    fun `la ruta circular si llega al completar la vuelta`() {
        val end = getNavigationProgress(loop, at(0.0, 5.0), null, 8.0, previousAlong = 1_960.0)
        assertTrue(end.arrived)
    }

    @Test
    fun `ida y vuelta avanza sin saltar de tramo`() {
        var along: Double? = null
        val path = (0..1_000 step 20).map { it.toDouble() } + (980 downTo 0 step 20).map { it.toDouble() }
        var expected = 0.0
        for (north in path) {
            // Ruido lateral alternado, como un GPS real.
            val east = if ((north / 20).toInt() % 2 == 0) 4.0 else -4.0
            val progress = getNavigationProgress(outAndBack, at(north, east), null, 8.0, along)
            assertEquals("en $north m", expected, progress.distanceAlong, 25.0)
            along = progress.distanceAlong
            expected = minOf(2_000.0, expected + 20)
        }
    }

    @Test
    fun `lejos del destino no marca llegada`() {
        val straight = route(at(0.0, 0.0), at(1_000.0, 0.0))
        assertFalse(getNavigationProgress(straight, at(1_000.0, 400.0), null, 8.0).arrived)
        assertTrue(getNavigationProgress(straight, at(990.0, 3.0), null, 8.0).arrived)
    }

    @Test
    fun `tras perder la senal vuelve a encontrar la ruta`() {
        val straight = route(at(0.0, 0.0), at(5_000.0, 0.0))
        assertEquals(4_000.0, getNavigationProgress(straight, at(4_000.0, 0.0), null, 8.0, 100.0).distanceAlong, 5.0)
    }

    @Test
    fun `recalcular conserva solo las paradas pendientes`() {
        val stops = listOf(at(500.0, 0.0), at(500.0, 500.0))
        assertEquals(stops, remainingStops(loop, stops, 100.0))
        assertEquals(stops.drop(1), remainingStops(loop, stops, 700.0))
        assertEquals(emptyList<GeoPoint>(), remainingStops(loop, stops, 1_500.0))
    }

    @Test
    fun `la voz avisa por etapas y dice la distancia`() {
        assertEquals(VoiceStage.FAR, voiceStage(900.0))
        assertNull(voiceStage(400.0))
        assertEquals(VoiceStage.APPROACH, voiceStage(290.0))
        assertEquals(VoiceStage.NOW, voiceStage(20.0))
        com.nortia.app.i18n.AppLocale.current = "es"
        assertEquals("En 300 metros, gira a la derecha.", voicePrompt(290.0, "Gira a la derecha.", VoiceStage.APPROACH))
        assertEquals("Ahora, gira a la derecha.", voicePrompt(110.0, "Gira a la derecha.", VoiceStage.NOW))
        assertEquals("En 1 kilómetro, gira a la derecha.", voicePrompt(990.0, "Gira a la derecha.", VoiceStage.FAR))
        assertEquals("En 60 metros, gira a la derecha.", voicePrompt(58.0, "Gira a la derecha.", VoiceStage.APPROACH))
        assertEquals("En 1.8 kilómetros, gira a la derecha.", voicePrompt(1_800.0, "Gira a la derecha.", VoiceStage.FAR))
    }

    @Test
    fun `la antelacion de la voz depende de la velocidad`() {
        assertEquals(VoiceDistances(null, 60.0, 15.0), voiceDistances(1.4))
        val city = voiceDistances(40 / 3.6)
        assertEquals(1_000.0, city.far!!, 0.0)
        assertEquals(222.0, city.approach, 1.0)
        assertEquals(44.0, city.now, 1.0)
        val highway = voiceDistances(110 / 3.6)
        assertEquals(1_833.0, highway.far!!, 1.0)
        assertEquals(600.0, highway.approach, 0.0)
        assertEquals(120.0, highway.now, 0.0)

        assertNull(voiceStage(900.0, 1.4))
        assertEquals(VoiceStage.FAR, voiceStage(1_700.0, 110 / 3.6))
        assertNull(voiceStage(700.0, 110 / 3.6))
    }

    @Test
    fun `la velocidad se suaviza y se conserva al detenerse`() {
        assertNull(smoothSpeed(null, 0.0))
        assertEquals(10.0, smoothSpeed(null, 10.0)!!, 0.0)
        assertEquals(14.0, smoothSpeed(10.0, 20.0)!!, 0.001)
        assertEquals(10.0, smoothSpeed(10.0, 0.0)!!, 0.0)
        assertEquals(10.0, smoothSpeed(10.0, null)!!, 0.0)
    }
}
