package com.nortia.app.data

import org.junit.Assert.assertEquals
import org.junit.Test

class MarkerSizingTest {
    @Test
    fun normalizesMarkerScaleAndMapMarkerSize() {
        assertEquals(0.5f, MarkerSizing.normalizeMarkerScale(0.1f))
        assertEquals(2.0f, MarkerSizing.normalizeMarkerScale(9f))
        assertEquals(1.3f, MarkerSizing.normalizeMarkerScale(1.26f))
        assertEquals(1.0f, MarkerSizing.normalizeMarkerScale(Float.NaN))

        assertEquals(0.5f, MarkerSizing.normalizeMapMarkerSize(0.2f))
        assertEquals(2.0f, MarkerSizing.normalizeMapMarkerSize(3.4f))
        assertEquals(1.5f, MarkerSizing.normalizeMapMarkerSize(1.48f))
        assertEquals(1.0f, MarkerSizing.normalizeMapMarkerSize(Double.NaN))
    }

    @Test
    fun computesVehicleMarkerSizeOnlyFromMarkerScale() {
        assertEquals(0.34f, MarkerSizing.vehicleMarkerIconSize(1f), 0.0001f)
        assertEquals(0.68f, MarkerSizing.vehicleMarkerIconSize(2f), 0.0001f)
        assertEquals(0.17f, MarkerSizing.vehicleMarkerIconSize(0.5f), 0.0001f)
    }

    @Test
    fun computesPlaceMarkerSizesFromMapMarkerSize() {
        assertEquals(0.66f, MarkerSizing.poiIconSize(1f), 0.0001f)
        assertEquals(1.32f, MarkerSizing.poiIconSize(2f), 0.0001f)
        assertEquals(0.33f, MarkerSizing.poiIconSize(0.5f), 0.0001f)

        assertEquals(7f, MarkerSizing.savedPlaceRadius(1f), 0.0001f)
        assertEquals(14f, MarkerSizing.savedPlaceRadius(2f), 0.0001f)
        assertEquals(3.5f, MarkerSizing.savedPlaceRadius(0.5f), 0.0001f)

        assertEquals(0.72f, MarkerSizing.savedPlaceIconSize(1f), 0.0001f)
        assertEquals(1.44f, MarkerSizing.savedPlaceIconSize(2f), 0.0001f)
        assertEquals(0.36f, MarkerSizing.savedPlaceIconSize(0.5f), 0.0001f)
    }
}
