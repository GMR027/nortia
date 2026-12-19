package com.nortia.app.data

import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.util.UUID

data class MapColorToken(val id: String, val label: String)

data class MapColorTokenGroup(val title: String, val tokens: List<MapColorToken>)

data class MapColorProfile(
    val id: String,
    val name: String,
    val baseStyle: String,
    val tokens: Map<String, String> = emptyMap(),
    val createdAt: String = Instant.now().toString(),
    val updatedAt: String = Instant.now().toString(),
) {
    fun normalized(): MapColorProfile {
        val base = MapColorProfiles.normalizeBase(baseStyle)
        val clean = LinkedHashMap<String, String>()
        for (token in MapColorProfiles.allTokens) {
            val raw = tokens[token.id] ?: continue
            if (token.id == MapColorProfiles.TOKEN_ROUTE) {
                val hex = MapColorProfiles.normalizeHex(raw) ?: continue
                clean[token.id] = hex
                continue
            }
            val hex = MapColorProfiles.normalizeHex(raw) ?: continue
            val default = MapColorProfiles.defaultColor(base, token.id)
            if (default.isNotEmpty() && hex.equals(default, ignoreCase = true)) continue
            clean[token.id] = hex
        }
        return copy(
            name = name.trim().take(60),
            baseStyle = base,
            tokens = clean,
        )
    }

    fun effectiveColor(tokenId: String): String {
        tokens[tokenId]?.let { MapColorProfiles.normalizeHex(it) }?.let { return it }
        return MapColorProfiles.defaultColor(baseStyle, tokenId)
    }

    fun routeColorOverride(): String? =
        tokens[MapColorProfiles.TOKEN_ROUTE]?.let { MapColorProfiles.normalizeHex(it) }

    fun toJson(): JSONObject {
        val tokensJson = JSONObject()
        for ((key, value) in tokens) tokensJson.put(key, value)
        return JSONObject()
            .put("version", MapColorProfiles.SCHEMA_VERSION)
            .put("id", id)
            .put("name", name)
            .put("baseStyle", baseStyle)
            .put("tokens", tokensJson)
            .put("createdAt", createdAt)
            .put("updatedAt", updatedAt)
    }

    companion object {
        fun fromJson(obj: JSONObject?): MapColorProfile? {
            if (obj == null) return null
            val id = obj.optString("id").trim()
            val name = obj.optString("name").trim().take(60)
            if (id.isEmpty() || name.isEmpty()) return null
            val base = MapColorProfiles.normalizeBase(obj.optString("baseStyle"))
            val tokens = LinkedHashMap<String, String>()
            val tokensObj = obj.optJSONObject("tokens")
            if (tokensObj != null) {
                for (key in tokensObj.keys()) {
                    if (key !in MapColorProfiles.tokenIds) continue
                    val value = tokensObj.optString(key)
                    if (key == MapColorProfiles.TOKEN_ROUTE) {
                        MapColorProfiles.normalizeHex(value)?.let { tokens[key] = it }
                    } else {
                        val hex = MapColorProfiles.normalizeHex(value) ?: continue
                        val default = MapColorProfiles.defaultColor(base, key)
                        if (default.isNotEmpty() && hex.equals(default, ignoreCase = true)) continue
                        tokens[key] = hex
                    }
                }
            }
            val now = Instant.now().toString()
            return MapColorProfile(
                id = id,
                name = name,
                baseStyle = base,
                tokens = tokens,
                createdAt = obj.optString("createdAt").ifBlank { now },
                updatedAt = obj.optString("updatedAt").ifBlank { now },
            ).normalized()
        }

        fun listFromJson(raw: String?): List<MapColorProfile> {
            if (raw.isNullOrBlank()) return emptyList()
            return try {
                val arr = JSONArray(raw)
                val seen = HashSet<String>()
                val result = ArrayList<MapColorProfile>()
                for (i in 0 until arr.length()) {
                    val profile = fromJson(arr.optJSONObject(i)) ?: continue
                    if (!seen.add(profile.id)) continue
                    result.add(profile)
                    if (result.size >= MapColorProfiles.MAX_PROFILES) break
                }
                result
            } catch (_: Exception) {
                emptyList()
            }
        }

        fun listToJson(profiles: List<MapColorProfile>): JSONArray {
            val arr = JSONArray()
            for (profile in profiles.take(MapColorProfiles.MAX_PROFILES)) arr.put(profile.toJson())
            return arr
        }

        fun newProfile(name: String, baseStyle: String, id: String = UUID.randomUUID().toString()): MapColorProfile {
            val now = Instant.now().toString()
            return MapColorProfile(
                id = id,
                name = name.trim().take(60),
                baseStyle = MapColorProfiles.normalizeBase(baseStyle),
                tokens = emptyMap(),
                createdAt = now,
                updatedAt = now,
            )
        }
    }
}

object MapColorProfiles {
    const val SCHEMA_VERSION = 1
    const val MAX_PROFILES = 20
    const val BASE_MERCEDES = "mercedes"
    const val BASE_DARK = "dark"
    const val TOKEN_ROUTE = "route"

    val baseStyles = listOf(BASE_MERCEDES, BASE_DARK)

    val groups: List<MapColorTokenGroup> = listOf(
        MapColorTokenGroup(
            "Terreno",
            listOf(
                MapColorToken("background", "Fondo"),
                MapColorToken("residential", "Zonas residenciales"),
                MapColorToken("wood", "Bosque"),
                MapColorToken("grass", "Pasto"),
                MapColorToken("sand", "Arena"),
                MapColorToken("park", "Parques"),
            ),
        ),
        MapColorTokenGroup(
            "Agua",
            listOf(
                MapColorToken("water", "Agua"),
                MapColorToken("waterOutline", "Contorno de agua"),
                MapColorToken("waterway", "Ríos"),
            ),
        ),
        MapColorTokenGroup(
            "Edificios y límites",
            listOf(
                MapColorToken("building", "Edificios"),
                MapColorToken("buildingOutline", "Contorno de edificios"),
                MapColorToken("boundary", "Límites administrativos"),
            ),
        ),
        MapColorTokenGroup(
            "Vías",
            listOf(
                MapColorToken("roadMajor", "Vías principales"),
                MapColorToken("roadMajorCasing", "Contorno principal"),
                MapColorToken("roadSecondary", "Vías secundarias"),
                MapColorToken("roadSecondaryCasing", "Contorno secundario"),
                MapColorToken("roadTertiary", "Vías terciarias"),
                MapColorToken("roadTertiaryCasing", "Contorno terciario"),
                MapColorToken("roadMinor", "Calles menores"),
                MapColorToken("roadMinorCasing", "Contorno de calles"),
            ),
        ),
        MapColorTokenGroup(
            "Etiquetas y relieve",
            listOf(
                MapColorToken("labelWater", "Etiquetas de agua"),
                MapColorToken("labelRoad", "Etiquetas de calles"),
                MapColorToken("labelPlace", "Etiquetas de lugares"),
                MapColorToken("labelHalo", "Halo de etiquetas"),
                MapColorToken("hillshadeShadow", "Relieve: sombras"),
                MapColorToken("hillshadeHighlight", "Relieve: luces"),
                MapColorToken("hillshadeAccent", "Relieve: acento"),
            ),
        ),
        MapColorTokenGroup(
            "Marcadores",
            listOf(
                MapColorToken("markerBackground", "Fondo del marcador"),
                MapColorToken("markerBorder", "Borde del marcador"),
                MapColorToken("markerIcon", "Icono del marcador"),
            ),
        ),
        MapColorTokenGroup(
            "Ruta",
            listOf(
                MapColorToken(TOKEN_ROUTE, "Color de ruta (opcional)"),
            ),
        ),
    )

    val allTokens: List<MapColorToken> = groups.flatMap { it.tokens }
    val tokenIds: Set<String> = allTokens.map { it.id }.toSet()

    private val mercedesDefaults: Map<String, String> = mapOf(
        "background" to "#E8E6DF",
        "residential" to "#EFEDE6",
        "wood" to "#D8E3D0",
        "grass" to "#E0E8D6",
        "sand" to "#EEE7D1",
        "park" to "#DCE7CF",
        "water" to "#9FC4D4",
        "waterOutline" to "#7FA9BC",
        "waterway" to "#9FC4D4",
        "building" to "#D8D3C7",
        "buildingOutline" to "#B8B2A5",
        "boundary" to "#B8B1A3",
        "roadMajor" to "#F2C200",
        "roadMajorCasing" to "#B88900",
        "roadSecondary" to "#D9C393",
        "roadSecondaryCasing" to "#A99462",
        "roadTertiary" to "#CFCFCD",
        "roadTertiaryCasing" to "#A3A3A1",
        "roadMinor" to "#DCDCDC",
        "roadMinorCasing" to "#A6A6A6",
        "labelWater" to "#4C6F82",
        "labelRoad" to "#4B4B4B",
        "labelPlace" to "#2E2E2E",
        "labelHalo" to "#FFFFFF",
        "hillshadeShadow" to "#000000",
        "hillshadeHighlight" to "#FFFFFF",
        "hillshadeAccent" to "#000000",
        "markerBackground" to "#0B1A2B",
        "markerBorder" to "#F2C200",
        "markerIcon" to "#F2C200",
        TOKEN_ROUTE to "",
    )

    private val darkDefaults: Map<String, String> = mapOf(
        "background" to "#051425",
        "residential" to "#0E1C2D",
        "wood" to "#0B2424",
        "grass" to "#0D2A2A",
        "sand" to "#1F2623",
        "park" to "#0D2A2A",
        "water" to "#07243A",
        "waterOutline" to "#1F5A75",
        "waterway" to "#07243A",
        "building" to "#16222E",
        "buildingOutline" to "#2C3A4C",
        "boundary" to "#2C3A4C",
        "roadMajor" to "#F2C200",
        "roadMajorCasing" to "#07111C",
        "roadSecondary" to "#9C8C68",
        "roadSecondaryCasing" to "#07111C",
        "roadTertiary" to "#4B5C6D",
        "roadTertiaryCasing" to "#07111C",
        "roadMinor" to "#3B4A59",
        "roadMinorCasing" to "#07111C",
        "labelWater" to "#7FB8D4",
        "labelRoad" to "#C7D1DA",
        "labelPlace" to "#E8E6DF",
        "labelHalo" to "#051425",
        "hillshadeShadow" to "#000000",
        "hillshadeHighlight" to "#FFFFFF",
        "hillshadeAccent" to "#000000",
        "markerBackground" to "#0B1A2B",
        "markerBorder" to "#F2C200",
        "markerIcon" to "#F2C200",
        TOKEN_ROUTE to "",
    )

    private val defaultsByBase = mapOf(
        BASE_MERCEDES to mercedesDefaults,
        BASE_DARK to darkDefaults,
    )

    fun normalizeBase(base: String?): String =
        if (base?.trim()?.lowercase() == BASE_DARK) BASE_DARK else BASE_MERCEDES

    fun defaultColor(base: String, tokenId: String): String =
        defaultsByBase[normalizeBase(base)]?.get(tokenId).orEmpty()

    fun normalizeHex(value: String?): String? {
        val raw = value?.trim().orEmpty()
        if (raw.isEmpty()) return null
        val body = raw.removePrefix("#")
        val expanded = when (body.length) {
            3 -> body.map { "$it$it" }.joinToString("")
            6 -> body
            else -> return null
        }
        if (!expanded.all { it in '0'..'9' || it in 'a'..'f' || it in 'A'..'F' }) return null
        return "#" + expanded.uppercase()
    }

    fun baseLabelKey(base: String): String =
        if (normalizeBase(base) == BASE_DARK) "Noche" else "Nortia Design"
}
