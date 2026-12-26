package com.nortia.app.data

import org.json.JSONArray
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class LaneGuidanceTest {
    @Test
    fun parsesValhallaLanesAndSkipsEmptyOnes() {
        val lanes = LaneGuidance.parse(
            JSONArray("""[{"directions":8},{"directions":66,"valid":64},{"directions":0},{"directions":64,"valid":64,"active":64}]"""),
        )
        assertEquals(
            listOf(NavigationLane(8), NavigationLane(66, valid = 64), NavigationLane(64, valid = 64, active = 64)),
            lanes,
        )
        assertTrue(LaneGuidance.parse(null).isEmpty())
    }

    @Test
    fun highlightsTheUsefulDirectionLikeTheWeb() {
        val hints = LaneGuidance.hints(
            listOf(NavigationLane(8), NavigationLane(66, valid = 64), NavigationLane(64, valid = 64, active = 64)),
            maneuverType = 10,
        )
        assertEquals(
            listOf(
                LaneHint(LaneState.INVALID, LaneDirection.LEFT, emptyList()),
                LaneHint(LaneState.POSSIBLE, LaneDirection.RIGHT, listOf(LaneDirection.STRAIGHT)),
                LaneHint(LaneState.RECOMMENDED, LaneDirection.RIGHT, emptyList()),
            ),
            hints,
        )
    }

    @Test
    fun lanesReachTheManeuverCandidate() {
        val plan = RoutePlan(
            coordinates = listOf(GeoPoint(24.0, -110.0), GeoPoint(24.002, -110.0), GeoPoint(24.002, -109.998)),
            distanceMeters = 400.0,
            durationSeconds = 60,
            shape = "",
            maneuvers = listOf(
                RouteManeuver("m", 10, "Gira", "Gira", 1, 2, 30.0, null, lanes = listOf(NavigationLane(64, 64, 64))),
            ),
            mode = "car",
            destination = "Destino",
            destinationLat = 24.002,
            destinationLng = -109.998,
        )
        val route = buildNavigationRoute(plan)!!
        assertEquals(1, route.maneuvers.single().lanes.size)
    }
}
