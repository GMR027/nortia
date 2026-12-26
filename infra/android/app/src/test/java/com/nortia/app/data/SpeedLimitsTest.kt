package com.nortia.app.data

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SpeedLimitsTest {
    private fun maneuver(id: String, index: Int, chained: Boolean = false) =
        RouteManeuver(id, 10, "Gira", "Gira", index, index, 10.0, "Calle $id", chained = chained)

    private val route = buildNavigationRoute(
        RoutePlan(
            coordinates = (0..5).map { GeoPoint(24.0 + it * 0.001, -110.0) },
            distanceMeters = 0.0,
            durationSeconds = 60,
            shape = "",
            maneuvers = listOf(maneuver("a", 1, chained = true), maneuver("b", 2), maneuver("c", 4)),
            mode = "car",
            destination = "Destino",
            destinationLat = 24.005,
            destinationLng = -110.0,
        ),
    )!!

    @Test
    fun placesLimitsAndLeavesGapsWithoutData() {
        val edges = SpeedLimits.parse(
            JSONObject(
                """{"edges":[
                {"begin_shape_index":0,"end_shape_index":1,"speed_limit":60},
                {"begin_shape_index":1,"end_shape_index":2,"speed_limit":60},
                {"begin_shape_index":2,"end_shape_index":3},
                {"begin_shape_index":2,"end_shape_index":3,"speed_limit":"unlimited"},
                {"begin_shape_index":2,"end_shape_index":3,"speed_limit":255},
                {"begin_shape_index":2,"end_shape_index":3,"speed_limit":0}]}""",
            ),
            baseIndex = 1,
        )
        assertEquals(listOf(SpeedLimitEdge(1, 2, 60), SpeedLimitEdge(2, 3, 60)), edges)

        val spans = SpeedLimits.spans(route, edges)
        assertEquals(1, spans.size)
        assertNull(SpeedLimits.at(spans, 0.0))
        assertEquals(60, SpeedLimits.at(spans, route.cumulative[1]))
        assertNull(SpeedLimits.at(spans, route.cumulative[3]))
        assertTrue(SpeedLimits.parse(JSONObject("{}"), 0).isEmpty())
    }

    @Test
    fun warnsOnlyAboveTheMargin() {
        assertFalse(SpeedLimits.isOver(65, 60))
        assertTrue(SpeedLimits.isOver(66, 60))
        assertFalse(SpeedLimits.isOver(150, null))
    }

    @Test
    fun showsTheChainedManeuverOnlyWhenMarked() {
        val first = getNavigationProgress(route, route.coordinates[0], null, 5.0)
        assertEquals("b", first.followingManeuver?.id)
        val second = getNavigationProgress(route, route.coordinates[1], null, 5.0)
        assertEquals("b", second.nextManeuver?.id)
        assertNull(second.followingManeuver)
    }
}
