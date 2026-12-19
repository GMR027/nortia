package com.nortia.app.data

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class MapColorProfileTest {
    private fun asset(name: String): String {
        val candidates = listOf(
            File("src/main/assets/styles/$name.json"),
            File("app/src/main/assets/styles/$name.json"),
        )
        val file = candidates.firstOrNull { it.exists() }
        return file?.readText() ?: error("No se encontró el estilo $name")
    }

    @Test
    fun emptyProfileLeavesBaseStyleUntouched() {
        val base = asset("mercedes2013")
        assertEquals(base, MapStyleTransformer.apply(base, null))
        val profile = MapColorProfile.newProfile("Base", "mercedes")
        assertEquals(base, MapStyleTransformer.apply(base, profile))
    }

    @Test
    fun appliesGuidedTokensToExpectedLayers() {
        val profile = MapColorProfile.newProfile("Atardecer", "mercedes").copy(
            tokens = mapOf(
                "background" to "#112233",
                "water" to "#445566",
                "building" to "#778899",
                "roadMajor" to "#ff0000",
                "roadMinor" to "#00ff00",
                "labelHalo" to "#abcdef",
                "route" to "#123456",
            ),
        ).normalized()
        val root = JSONObject(MapStyleTransformer.apply(asset("mercedes2013"), profile))
        val layers = LinkedHashMap<String, JSONObject>()
        val arr = root.getJSONArray("layers")
        for (i in 0 until arr.length()) {
            val layer = arr.getJSONObject(i)
            layers[layer.getString("id")] = layer
        }

        assertEquals("#112233", layers.getValue("background").getJSONObject("paint").getString("background-color"))
        assertEquals("#445566", layers.getValue("water").getJSONObject("paint").getString("fill-color"))
        assertEquals("#778899", layers.getValue("building").getJSONObject("paint").getString("fill-color"))
        assertEquals("#778899", layers.getValue("building-3d").getJSONObject("paint").getString("fill-extrusion-color"))
        assertEquals("#FF0000", layers.getValue("road-major").getJSONObject("paint").getString("line-color"))
        assertEquals("#00FF00", layers.getValue("road-minor").getJSONObject("paint").getString("line-color"))
        assertEquals("#ABCDEF", layers.getValue("place-city").getJSONObject("paint").getString("text-halo-color"))
        assertEquals("#ABCDEF", layers.getValue("road-label-major").getJSONObject("paint").getString("text-halo-color"))
        assertEquals("#123456", layers.getValue("route").getJSONObject("paint").getString("line-color"))
        assertEquals("#123456", layers.getValue("route-glow").getJSONObject("paint").getString("line-color"))
    }

    @Test
    fun ignoresUnknownTokensAndInvalidColors() {
        val profile = MapColorProfile.newProfile("Raro", "dark").copy(
            tokens = mapOf("background" to "not-a-color", "unknown" to "#ffffff"),
        ).normalized()
        assertTrue(profile.tokens.isEmpty())
        val profile2 = MapColorProfile.fromJson(
            JSONObject(
                """{"version":1,"id":"p1","name":"Test","baseStyle":"dark","tokens":{"background":"#abc","unknown":"#123456","water":"oops"}}""",
            ),
        )
        assertNotNull(profile2)
        assertEquals("#AABBCC", profile2!!.tokens["background"])
        assertFalse(profile2.tokens.containsKey("unknown"))
        assertFalse(profile2.tokens.containsKey("water"))
    }

    @Test
    fun normalizesDefaultsAndRoundTripsList() {
        val raw = MapColorProfile.newProfile("Claro", "mercedes").copy(
            tokens = mapOf(
                "background" to "#E8E6DF", // igual al default: se elimina
                "water" to "#123456",
                "route" to "#abcdef",
            ),
            updatedAt = "2026-01-01T00:00:00Z",
            createdAt = "2026-01-01T00:00:00Z",
        ).normalized()
        assertEquals(setOf("water", "route"), raw.tokens.keys)
        assertEquals("#123456", raw.tokens["water"])
        assertEquals("#ABCDEF", raw.routeColorOverride())
        val json = MapColorProfile.listToJson(listOf(raw))
        val parsed = MapColorProfile.listFromJson(json.toString())
        assertEquals(1, parsed.size)
        assertEquals(raw.id, parsed[0].id)
        assertEquals("Claro", parsed[0].name)
        assertEquals("#123456", parsed[0].tokens["water"])
        assertEquals("#ABCDEF", parsed[0].tokens["route"])
    }

    @Test
    fun rejectsDuplicateAndInvalidProfiles() {
        val arr = JSONArray()
            .put(JSONObject("""{"id":"a","name":"A","baseStyle":"mercedes","tokens":{}}"""))
            .put(JSONObject("""{"id":"a","name":"Duplicado","baseStyle":"mercedes","tokens":{}}"""))
            .put(JSONObject("""{"id":"b","name":"","baseStyle":"mercedes","tokens":{}}"""))
            .put(JSONObject("""{"id":"c","name":"C","baseStyle":"dark","tokens":{"water":"#112233"}}"""))
        val list = MapColorProfile.listFromJson(arr.toString())
        assertEquals(listOf("a", "c"), list.map { it.id })
        assertNull(MapColorProfile.fromJson(null))
        assertEquals("Noche", MapColorProfiles.baseLabelKey("dark"))
        assertEquals("Nortia Design", MapColorProfiles.baseLabelKey("mercedes"))
    }

    @Test
    fun markerTokensCustomizePoiMarkerColors() {
        val profile = MapColorProfile.newProfile("Neón", "dark").copy(
            tokens = mapOf(
                "markerBackground" to "#221133",
                "markerBorder" to "#ff8800",
                "markerIcon" to "#00ffcc",
            ),
        ).normalized()
        val colors = PoiMarkerColors.fromProfile(profile)
        assertEquals(0xFF221133.toInt(), colors.background)
        assertEquals(0xFFFF8800.toInt(), colors.border)
        assertEquals(0xFF00FFCC.toInt(), colors.icon)
        val defaults = PoiMarkerColors.fromProfile(null)
        assertEquals(0xFF0B1A2B.toInt(), defaults.background)
        assertEquals(0xFFF2C200.toInt(), defaults.border)
        assertEquals(0xFFF2C200.toInt(), defaults.icon)
    }

    @Test
    fun defaultsAreValidHexForEveryBase() {
        for (base in MapColorProfiles.baseStyles) {
            for (token in MapColorProfiles.allTokens) {
                val value = MapColorProfiles.defaultColor(base, token.id)
                if (token.id == MapColorProfiles.TOKEN_ROUTE) {
                    assertEquals("", value)
                } else {
                    assertNotNull("$base/${token.id}", MapColorProfiles.normalizeHex(value))
                }
            }
        }
    }
}
