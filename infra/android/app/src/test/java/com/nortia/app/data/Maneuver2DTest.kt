package com.nortia.app.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.abs

class Maneuver2DTest {
    private fun route(): NavigationRoute {
        val coords = listOf(
            GeoPoint(24.1400, -110.3200),
            GeoPoint(24.1410, -110.3200),
            GeoPoint(24.1420, -110.3200),
            GeoPoint(24.1420, -110.3180),
            GeoPoint(24.1420, -110.3160),
        )
        val cumulative = ArrayList<Double>()
        var total = 0.0
        for (i in coords.indices) {
            if (i > 0) total += distanceMeters(coords[i - 1], coords[i])
            cumulative.add(total)
        }
        return NavigationRoute(
            coordinates = coords,
            cumulative = cumulative,
            totalDistance = total,
            totalTimeSeconds = 120.0,
            maneuvers = emptyList(),
            destination = "Destino",
            mode = "car",
        )
    }

    private fun maneuver(type: Int = 10, begin: Double = 140.0, end: Double = 170.0, street: String? = "Nevado de Colima") =
        NavigationManeuver(
            id = "m1",
            type = type,
            instruction = "Gira a la derecha hacia Calle Nevado de Colima",
            verbal = "Gira a la derecha",
            beginIndex = 2,
            endIndex = 3,
            beginDistance = begin,
            endDistance = end,
            timeSeconds = 20.0,
            streetName = street,
        )

    private fun progress(maneuver: NavigationManeuver?, along: Double = 80.0, arrived: Boolean = false) =
        NavigationProgress(
            position = GeoPoint(24.1408, -110.3200),
            heading = 0.0,
            distanceAlong = along,
            distanceFromRoute = 2.0,
            progress = 0.2,
            currentManeuver = null,
            nextManeuver = maneuver,
            distanceToNext = maneuver?.let { (it.beginDistance - along).coerceAtLeast(0.0) } ?: 0.0,
            remainingDistance = 200.0,
            remainingTimeSeconds = 40.0,
            arrived = arrived,
            nearestIndex = 0,
        )

    @Test
    fun mapsValhallaTypesToDirectionAndKind() {
        assertEquals(Maneuver2DDirection.RIGHT, Maneuver2DEngine.directionFor(10))
        assertEquals(Maneuver2DDirection.LEFT, Maneuver2DEngine.directionFor(15))
        assertEquals(Maneuver2DDirection.SHARP_LEFT, Maneuver2DEngine.directionFor(14))
        assertEquals(Maneuver2DDirection.UTURN, Maneuver2DEngine.directionFor(13))
        assertEquals(Maneuver2DDirection.STRAIGHT, Maneuver2DEngine.directionFor(0))
        assertEquals(Maneuver2DKind.ROUNDABOUT, Maneuver2DEngine.kindFor(26))
        assertEquals(Maneuver2DKind.LANES, Maneuver2DEngine.kindFor(18))
        assertEquals(Maneuver2DKind.TUNNEL, Maneuver2DEngine.kindFor(10, "Entra al túnel"))
        assertEquals(Maneuver2DKind.BRIDGE, Maneuver2DEngine.kindFor(10, "Cruza el puente"))
        assertEquals(Maneuver2DKind.TURN, Maneuver2DEngine.kindFor(10, "Gira a la derecha"))
    }

    @Test
    fun resolvesCandidateWithSettingsAndDistance() {
        val all = JunctionSettings(mode = "split", trigger = "all_maneuvers", distanceM = 200)
        val candidate = Maneuver2DEngine.candidateFor(progress(maneuver()), all)
        assertNotNull(candidate)
        assertEquals(Maneuver2DKind.TURN, candidate!!.kind)
        assertEquals(Maneuver2DDirection.RIGHT, candidate.direction)
        assertEquals(60.0, candidate.distanceMeters, 0.05)
        assertEquals("maneuver-m1", candidate.id)

        assertNull(Maneuver2DEngine.candidateFor(progress(maneuver(type = 4)), all))
        assertNull(Maneuver2DEngine.candidateFor(progress(null), all))
        assertNull(Maneuver2DEngine.candidateFor(progress(maneuver(), arrived = true), all))
        assertNull(Maneuver2DEngine.candidateFor(progress(maneuver(begin = 300.0, end = 330.0)), all))

        val complexOnly = JunctionSettings(trigger = "complex_only", distanceM = 200)
        assertNull(Maneuver2DEngine.candidateFor(progress(maneuver(type = 10)), complexOnly))
        assertNotNull(Maneuver2DEngine.candidateFor(progress(maneuver(type = 26)), complexOnly))
        assertNotNull(Maneuver2DEngine.candidateFor(progress(maneuver(type = 18)), complexOnly))

        val shortRange = JunctionSettings(distanceM = 40)
        assertNull(Maneuver2DEngine.candidateFor(progress(maneuver(), along = 80.0), shortRange))
    }

    @Test
    fun buildsRouteUpGeometryAndCamera() {
        val nav = route()
        val candidate = Maneuver2DEngine.candidateFor(
            progress(maneuver(begin = 150.0, end = 180.0), along = 90.0),
            JunctionSettings(distanceM = 200),
        )!!
        val geometry = Maneuver2DEngine.buildGeometry(candidate, nav)
        assertNotNull(geometry)
        geometry!!
        assertTrue(geometry.route.size >= 2)
        assertEquals(150.0, geometry.actionDistance, 1.0)
        assertTrue(geometry.approachBearing.isFinite())
        assertTrue(geometry.approachBearing >= 0.0 && geometry.approachBearing <= 360.0)
        assertEquals(Maneuver2DDirection.RIGHT, geometry.direction)

        val camera = Maneuver2DEngine.fitCamera(geometry, 880.0, 400.0)
        assertTrue(camera.zoom in 15.6..18.8)
        assertTrue(camera.centerLat in 24.13..24.15)
        assertTrue(camera.centerLng in -110.33..-110.31)
        val expectedBearing = ((geometry.approachBearing % 360.0) + 360.0) % 360.0
        assertTrue(abs(camera.bearing - expectedBearing) < 0.001)
        val cameraAgain = Maneuver2DEngine.fitCamera(geometry, 880.0, 400.0)
        assertEquals(camera, cameraAgain)
        assertTrue(geometry.id.contains(candidate.id))
    }

    @Test
    fun projectsRoutePointsAndProgress() {
        val points = listOf(
            Maneuver2DProjectedPoint(10f, 100f, 0.0),
            Maneuver2DProjectedPoint(110f, 100f, 100.0),
            Maneuver2DProjectedPoint(110f, 0f, 200.0),
        )
        val start = Maneuver2DEngine.pointOnProjectedRoute(points, 0.0)
        assertNotNull(start)
        assertEquals(10f, start!!.x, 0.01f)
        assertEquals(100f, start.y, 0.01f)
        assertEquals(90f, start.angle, 0.01f) // hacia la derecha en pantalla
        val middle = Maneuver2DEngine.pointOnProjectedRoute(points, 50.0)!!
        assertEquals(60f, middle.x, 0.01f)
        assertEquals(100f, middle.y, 0.01f)
        val end = Maneuver2DEngine.pointOnProjectedRoute(points, 200.0)!!
        assertEquals(110f, end.x, 0.01f)
        assertEquals(0f, end.y, 0.01f)
        assertEquals(0f, end.angle, 0.01f) // hacia arriba en pantalla
        assertNull(Maneuver2DEngine.pointOnProjectedRoute(emptyList(), 10.0))

        assertEquals(0.5f, Maneuver2DEngine.progressFraction(100.0, 200), 0.001f)
        assertEquals(1f, Maneuver2DEngine.progressFraction(500.0, 200), 0.001f)
        assertEquals(0f, Maneuver2DEngine.progressFraction(10.0, 0), 0.001f)
    }

    @Test
    fun renderableAndComplexRulesMatchVisualManeuvers() {
        assertFalse(Maneuver2DEngine.isRenderableManeuver(4))
        assertFalse(Maneuver2DEngine.isRenderableManeuver(1))
        assertTrue(Maneuver2DEngine.isRenderableManeuver(10))
        assertTrue(Maneuver2DEngine.isComplexManeuver(18))
        assertTrue(Maneuver2DEngine.isComplexManeuver(27))
        assertFalse(Maneuver2DEngine.isComplexManeuver(10))
    }

    /** Giro seguido de un tramo largo: en Valhalla endDistance queda a kilómetros. */
    private fun longStretchGeometry(type: Int, end: Double): Pair<Maneuver2DGeometry, Maneuver2DCamera> {
        val coords = listOf(
            GeoPoint(40.1600, -105.0800),
            GeoPoint(40.1645, -105.0800),
            GeoPoint(40.1645, -105.0050),
        )
        val begin = distanceMeters(coords[0], coords[1])
        val total = begin + distanceMeters(coords[1], coords[2])
        val nav = NavigationRoute(coords, listOf(0.0, begin, total), total, 400.0, emptyList(), "Destino", "car")
        val candidate = Maneuver2DEngine.candidateFor(
            progress(maneuver(type = type, begin = begin, end = begin + end), along = begin - 100.0),
            JunctionSettings(distanceM = 200),
        )!!
        val geometry = Maneuver2DEngine.buildGeometry(candidate, nav)!!
        return geometry to Maneuver2DEngine.fitCamera(geometry, 1000.0, 708.0)
    }

    @Test
    fun framesTheTurnWhenNextManeuverIsKilometersAway() {
        val (geometry, camera) = longStretchGeometry(type = 10, end = 6_300.0)
        val turn = GeoPoint(40.1645, -105.0800)
        val length = geometry.route.last().distance - geometry.route.first().distance
        assertTrue("recorte de $length m", length < 400.0)
        assertTrue(distanceMeters(turn, GeoPoint(camera.centerLat, camera.centerLng)) < 150.0)
        assertTrue("zoom ${camera.zoom}", camera.zoom > 16.5)
    }

    @Test
    fun keepsRoundaboutExitInsideTheCrop() {
        val (geometry, _) = longStretchGeometry(type = 26, end = 90.0)
        assertEquals(geometry.actionDistance + 90.0 + 125.0, geometry.route.last().distance, 1.0)
    }

    @Test
    fun stagesAdvanceWithDistanceAndNeverGoBack() {
        assertEquals(ManeuverStage.FAR, Maneuver2DEngine.stageFor(900.0, 1_000.0))
        assertEquals(ManeuverStage.MID, Maneuver2DEngine.stageFor(260.0, 1_000.0))
        assertEquals(ManeuverStage.NEAR, Maneuver2DEngine.stageFor(90.0, 1_000.0))
        assertEquals(ManeuverStage.NEAR, Maneuver2DEngine.stageFor(95.0, 200.0, ManeuverStage.NEAR))
        assertEquals(ManeuverStage.MID, Maneuver2DEngine.stageFor(280.0, 1_000.0, ManeuverStage.MID))
        // Etapas que durarían solo unos metros se omiten.
        assertEquals(ManeuverStage.MID, Maneuver2DEngine.stageFor(300.0, 300.0))
        assertEquals(ManeuverStage.NEAR, Maneuver2DEngine.stageFor(100.0, 100.0))
        assertEquals(null, Maneuver2DEngine.nextStage(ManeuverStage.NEAR))
    }

    @Test
    fun vehicleIsInsideTheSceneAtEveryStage() {
        for (lead in listOf(100, 150, 200, 300, 400, 700, 1_000)) {
            for (distance in lead downTo 1 step 5) {
                val stage = Maneuver2DEngine.stageFor(distance.toDouble(), lead.toDouble())
                val approach = Maneuver2DEngine.stageApproachMeters(stage, lead.toDouble())
                assertTrue("antelación $lead, a $distance m", approach > distance)
            }
        }
    }

    @Test
    fun longLeadFitsAShortPanelAndNearStageZoomsIn() {
        val coords = listOf(
            GeoPoint(40.1500, -105.0800),
            GeoPoint(40.1645, -105.0800),
            GeoPoint(40.1645, -105.0050),
        )
        val begin = distanceMeters(coords[0], coords[1])
        val total = begin + distanceMeters(coords[1], coords[2])
        val nav = NavigationRoute(coords, listOf(0.0, begin, total), total, 400.0, emptyList(), "Destino", "car")
        val candidate = Maneuver2DEngine.candidateFor(
            progress(maneuver(begin = begin, end = total), along = begin - 1_000.0),
            JunctionSettings(distanceM = 1_000),
        )!!
        val far = Maneuver2DEngine.buildGeometry(candidate, nav, ManeuverStage.FAR, 1_000.0)!!
        val near = Maneuver2DEngine.buildGeometry(candidate, nav, ManeuverStage.NEAR, 1_000.0)!!
        assertTrue(far.route.first().distance <= begin - 1_000.0)
        assertEquals(far.groupId, near.groupId)
        assertTrue(far.id != near.id)

        val camera = Maneuver2DEngine.fitCamera(far, 380.0, 230.0)
        val metersPerPixel = 40_075_016.686 * kotlin.math.cos(Math.toRadians(40.15)) /
            (512.0 * Math.pow(2.0, camera.zoom))
        assertTrue(1_018.0 / metersPerPixel < 230.0)
        assertTrue(Maneuver2DEngine.fitCamera(near, 380.0, 230.0).zoom > camera.zoom + 1.5)
    }

    @Test
    fun reusesSnapshotsOfSimilarSizeOnly() {
        assertTrue(Maneuver2DEngine.captureFitsFrame(1_050, 700, 1_050, 660))
        assertFalse(Maneuver2DEngine.captureFitsFrame(1_050, 700, 1_050, 1_900))
        assertFalse(Maneuver2DEngine.captureFitsFrame(0, 0, 1_050, 700))
    }
}
