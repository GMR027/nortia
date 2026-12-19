package com.nortia.app.data

import org.json.JSONObject

/**
 * Aplica los tokens de color de un perfil sobre el JSON de un estilo base de
 * MapLibre. Los tokens ausentes conservan intactas las propiedades originales.
 */
object MapStyleTransformer {
    fun apply(baseJson: String, profile: MapColorProfile?): String {
        if (profile == null || profile.tokens.isEmpty()) return baseJson
        val root = try {
            JSONObject(baseJson)
        } catch (_: Exception) {
            return baseJson
        }
        val layersArray = root.optJSONArray("layers") ?: return baseJson
        val layers = LinkedHashMap<String, JSONObject>()
        for (i in 0 until layersArray.length()) {
            val layer = layersArray.optJSONObject(i) ?: continue
            val id = layer.optString("id")
            if (id.isNotEmpty()) layers[id] = layer
        }

        fun setPaint(layerId: String, property: String, token: String) {
            val color = tokenColor(profile, token) ?: return
            val layer = layers[layerId] ?: return
            val paint = layer.optJSONObject("paint") ?: JSONObject().also { layer.put("paint", it) }
            paint.put(property, color)
        }

        fun setForEach(layerIds: List<String>, property: String, token: String) {
            for (id in layerIds) setPaint(id, property, token)
        }

        setPaint("background", "background-color", "background")
        setPaint("residential", "fill-color", "residential")
        setPaint("landcover-wood", "fill-color", "wood")
        setPaint("landcover-grass", "fill-color", "grass")
        setPaint("landcover-sand", "fill-color", "sand")
        setPaint("park", "fill-color", "park")
        setPaint("water", "fill-color", "water")
        setPaint("water-outline", "line-color", "waterOutline")
        setPaint("waterway", "line-color", "waterway")
        setPaint("building", "fill-color", "building")
        setPaint("building-3d", "fill-extrusion-color", "building")
        setPaint("building", "fill-outline-color", "buildingOutline")
        setPaint("building-outline", "line-color", "buildingOutline")
        setPaint("boundary", "line-color", "boundary")

        setPaint("road-major", "line-color", "roadMajor")
        setPaint("road-major-casing", "line-color", "roadMajorCasing")
        setPaint("road-secondary", "line-color", "roadSecondary")
        setPaint("road-secondary-casing", "line-color", "roadSecondaryCasing")
        setPaint("road-tertiary", "line-color", "roadTertiary")
        setPaint("road-tertiary-casing", "line-color", "roadTertiaryCasing")
        setPaint("road-minor", "line-color", "roadMinor")
        setPaint("road-minor-casing", "line-color", "roadMinorCasing")

        val roadLabels = listOf(
            "road-label-major",
            "road-label-secondary",
            "road-label-tertiary",
            "road-label-minor",
        )
        val placeLabels = listOf("place-city", "place-town", "place-village", "place-state")
        val allLabels = listOf("water-label") + roadLabels + placeLabels
        setPaint("water-label", "text-color", "labelWater")
        setForEach(roadLabels, "text-color", "labelRoad")
        setForEach(placeLabels, "text-color", "labelPlace")
        setForEach(allLabels, "text-halo-color", "labelHalo")

        setPaint("topographic-hillshade", "hillshade-shadow-color", "hillshadeShadow")
        setPaint("topographic-hillshade", "hillshade-highlight-color", "hillshadeHighlight")
        setPaint("topographic-hillshade", "hillshade-accent-color", "hillshadeAccent")

        setPaint("route", "line-color", MapColorProfiles.TOKEN_ROUTE)
        setPaint("route-glow", "line-color", MapColorProfiles.TOKEN_ROUTE)

        return root.toString()
    }

    private fun tokenColor(profile: MapColorProfile, token: String): String? =
        profile.tokens[token]?.let { MapColorProfiles.normalizeHex(it) }
}
