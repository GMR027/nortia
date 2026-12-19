package com.nortia.app.data

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

class RoutePacksTest {
    @get:Rule
    val tempFolder = TemporaryFolder()

    private val sampleCatalog = """
        {
          "schema_version": 1,
          "version": "2026-12-19",
          "base_url": "/route-packs/",
          "regions": [
            {
              "id": "mexico-city",
              "slug": "mexico-city",
              "name_es": "Ciudad de México",
              "name_en": "Mexico City",
              "country": "MX",
              "version": "2026-12-19",
              "bbox": {
                "min_lat": 19.0487187,
                "min_lng": -99.3649242,
                "max_lat": 19.5927573,
                "max_lng": -98.9403028
              },
              "size_bytes": 106927895,
              "sha256": "f87b90beeb9352377a943d7eac7cbd48a2999beeec2e231c02b249ccf300cfed",
              "file": "mexico-city-2026-12-19.tar.zst",
              "url": "/route-packs/mexico-city-2026-12-19.tar.zst",
              "modes": ["walk", "bike", "car", "truck", "ebike"],
              "built_at": "2026-12-19T06:52:20Z"
            }
          ]
        }
    """.trimIndent()

    @Test
    fun parsesCatalogAndBuildsAbsoluteDownloadUrl() {
        val entries = RoutePacksParser.parseCatalog(sampleCatalog)

        assertEquals(1, entries.size)
        val region = entries.single()
        assertEquals("mexico-city", region.id)
        assertEquals("Ciudad de México", region.nameEs)
        assertEquals("Mexico City", region.nameEn)
        assertEquals("2026-12-19", region.version)
        assertEquals(listOf("walk", "bike", "car", "truck", "ebike"), region.modes)
        assertEquals(106927895L, region.sizeBytes)
        assertEquals(
            "https://nortia.iguzman.com.mx/route-packs/mexico-city-2026-12-19.tar.zst",
            region.downloadUrl("https://nortia.iguzman.com.mx/"),
        )
    }

    @Test
    fun bboxContainsOnlyPointsInsideRegion() {
        val bbox = RoutePackBBox(
            minLat = 19.0487187,
            minLng = -99.3649242,
            maxLat = 19.5927573,
            maxLng = -98.9403028,
        )

        assertTrue(bbox.contains(19.4326, -99.1332))
        assertTrue(bbox.contains(bbox.minLat, bbox.minLng))
        assertFalse(bbox.contains(20.6597, -103.3496))
        assertFalse(bbox.contains(19.4326, -100.0))
    }

    @Test
    fun installedPackRoundTripsMetadata() {
        val entry = RoutePacksParser.parseCatalog(sampleCatalog).single()
        val installed = entry.toInstalled(installedAt = 1234L)

        val restored = InstalledRoutePack.fromJson(JSONObject(installed.toJson().toString()))

        assertEquals(installed, restored)
        assertEquals(entry.id, installed.toCatalogEntry().id)
    }

    @Test
    fun validatesExtractedPackFilesAndManifest() {
        val dir = tempFolder.newFolder("pack")
        listOf(
            "valhalla_tiles.tar",
            "admins.sqlite",
            "timezones.sqlite",
            "valhalla.json",
        ).forEach { File(dir, it).writeText("x") }
        File(dir, "elevation_data").mkdirs()
        File(dir, "manifest.json").writeText(
            """{"schema_version":1,"id":"mexico-city","version":"2026-12-19","attribution":"© OpenStreetMap contributors (ODbL 1.0)"}""",
        )

        val attribution = RoutePackArchive.validateExtracted(dir, "mexico-city", "2026-12-19")
        assertEquals("© OpenStreetMap contributors (ODbL 1.0)", attribution)

        File(dir, "manifest.json").writeText("""{"id":"jalisco","version":"2026-12-19"}""")
        val error = runCatching {
            RoutePackArchive.validateExtracted(dir, "mexico-city", "2026-12-19")
        }.exceptionOrNull()
        assertTrue(error is java.io.IOException)
    }
}
