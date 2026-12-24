package com.nortia.app.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class EbikeRangeTest {
    @Test
    fun `avisa solo si la ruta supera la autonomia`() {
        val vehicle = VehicleProfile(ebikeRangeKm = 60.0)
        assertEquals(false, vehicle.exceedsEbikeRange(59_900.0))
        assertEquals(true, vehicle.exceedsEbikeRange(60_100.0))
        assertNull(VehicleProfile().exceedsEbikeRange(1_000.0))
        assertNull(VehicleProfile(ebikeRangeKm = 0.0).exceedsEbikeRange(1_000.0))
    }
}
