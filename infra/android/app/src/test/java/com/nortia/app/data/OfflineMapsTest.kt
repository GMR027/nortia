package com.nortia.app.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class OfflineMapsTest {
    private val centro = OfflineRegion(
        id = "r1", slug = "centro-la-paz", nameEs = "Centro", nameEn = "Downtown",
        ownerId = null, minLng = -110.34, minLat = 24.12, maxLng = -110.29, maxLat = 24.17,
        minZoom = 6, maxZoom = 14, version = "1", sizeBytes = 0, sourceUrl = null, isActive = true,
    )

    @Test
    fun tileCountsGrowWithAreaAndZoom() {
        val small = OfflineMapsManager.countTiles(centro, 14, 14)
        assertTrue(small > 0)
        val full = OfflineMapsManager.countTiles(centro, 6, 14)
        assertTrue(full > small)
        val bigger = centro.copy(minLng = -110.45, maxLng = -110.20, minLat = 24.05, maxLat = 24.25)
        assertTrue(OfflineMapsManager.countTiles(bigger, 6, 14) > full)
    }

    @Test
    fun estimateAndFormatBytes() {
        val estimate = OfflineMapsManager.estimateRegionBytes(centro)
        assertTrue(estimate > 0)
        assertTrue(estimate < 500L * 1024 * 1024)
        assertEquals("0 B", OfflineMapsManager.formatBytes(0))
        assertEquals("1.0 KB", OfflineMapsManager.formatBytes(1024))
        assertEquals("1.0 MB", OfflineMapsManager.formatBytes(1024L * 1024))
        assertEquals("1.00 GB", OfflineMapsManager.formatBytes(1024L * 1024 * 1024))
    }
}
