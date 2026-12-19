package com.nortia.app

import com.nortia.app.data.GeoPoint
import com.nortia.app.data.bearingDegrees
import com.nortia.app.data.decodeValhallaShape
import com.nortia.app.data.distanceMeters
import com.nortia.app.data.formatDistance
import com.nortia.app.data.formatDuration
import com.nortia.app.data.maneuverIconName
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.abs

class GeoTest {
    private val walkShape =
        "ypp`m@lv}kqEaEuEmMaNsGoGsIgIoToQ_VwRgXuSuZiU{Z_VsXcTe[}U{[uUut@{j@g^mXiTsOox@om@sw@gm@yY}To\\wVup@}f@yu@ok@gs@aj@gu@}k@ch@xw@u\\uX}t@mm@iu@cj@qh@fz@gh@xy@yh@tz@yg@by@kh@|y@mh@`z@eh@vy@kHjL"

    @Test
    fun decodeValhallaShape_realRoute() {
        val coordinates = decodeValhallaShape(walkShape)
        assertEquals(36, coordinates.size)
        assertEquals(-110.3128, coordinates.first().lng, 0.01)
        assertEquals(24.1426, coordinates.first().lat, 0.01)
        assertEquals(-110.309, coordinates.last().lng, 0.01)
        assertEquals(24.162, coordinates.last().lat, 0.01)
        assertTrue(decodeValhallaShape("").isEmpty())
    }

    @Test
    fun distanceAndBearing_areCoherent() {
        val start = GeoPoint(24.142621, -110.312823)
        val end = GeoPoint(24.162034, -110.308971)
        val distance = distanceMeters(start, end)
        assertTrue(distance in 2100.0..2300.0)
        val bearing = bearingDegrees(start, end)
        assertTrue(abs(bearing - 5.0) < 15.0)
    }

    @Test
    fun formattingDistancesAndTimes() {
        assertEquals("800 m", formatDistance(800.0))
        assertEquals("2.9 km", formatDistance(2938.0))
        assertEquals("12 km", formatDistance(12000.0))
        assertEquals("20 min", formatDuration(1200))
        assertEquals("1 h 5 min", formatDuration(3900))
    }

    @Test
    fun maneuverIcons() {
        assertEquals("right", maneuverIconName(10))
        assertEquals("left", maneuverIconName(15))
        assertEquals("roundabout", maneuverIconName(26))
        assertEquals("destination", maneuverIconName(4))
        assertEquals("straight", maneuverIconName(0))
    }
}
