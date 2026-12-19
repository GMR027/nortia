package com.nortia.app.data

import kotlin.math.max
import kotlin.math.round

data class ElevationSample(
    val lng: Double,
    val lat: Double,
    val ele: Double?,
    val distanceM: Double,
    val t: String? = null,
)

fun buildElevationProfile(samples: List<ElevationSample>): List<TrackElevationPoint> =
    samples.map { sample ->
        TrackElevationPoint(
            lng = sample.lng,
            lat = sample.lat,
            ele = sample.ele?.takeIf { it.isFinite() }?.let { round(it * 10.0) / 10.0 },
            d = max(0.0, round(sample.distanceM * 10.0) / 10.0),
            t = sample.t,
        )
    }

fun parseElevationProfile(value: org.json.JSONArray?): List<TrackElevationPoint> {
    if (value == null) return emptyList()
    val result = ArrayList<TrackElevationPoint>(minOf(value.length(), 100_000))
    for (i in 0 until minOf(value.length(), 100_000)) {
        val item = value.optJSONObject(i) ?: continue
        val lng = item.optDouble("lng", Double.NaN)
        val lat = item.optDouble("lat", Double.NaN)
        val d = item.optDouble("d", Double.NaN)
        if (!lng.isFinite() || !lat.isFinite() || !d.isFinite()) continue
        val ele = if (item.has("ele") && !item.isNull("ele")) {
            item.optDouble("ele", Double.NaN).takeIf { it.isFinite() }
        } else null
        val t = item.optStringOrNull("t")
        result.add(TrackElevationPoint(lng, lat, ele, max(0.0, d), t))
    }
    return result
}

fun elevationProfileJson(profile: List<TrackElevationPoint>): org.json.JSONArray {
    val array = org.json.JSONArray()
    for (point in profile) {
        val item = org.json.JSONObject()
            .put("lng", point.lng)
            .put("lat", point.lat)
            .put("ele", point.ele ?: org.json.JSONObject.NULL)
            .put("d", point.d)
        if (point.t != null) item.put("t", point.t)
        array.put(item)
    }
    return array
}

fun ascentMeters(profile: List<TrackElevationPoint>): Double {
    val elevations = profile.mapNotNull { it.ele }.filter { it.isFinite() }
    if (elevations.size < 2) return 0.0
    var last = elevations.first()
    var ascent = 0.0
    for (elevation in elevations.drop(1)) {
        val difference = elevation - last
        if (difference >= 2.0) {
            ascent += difference
            last = elevation
        } else if (difference <= -2.0) {
            last = elevation
        }
    }
    return round(ascent * 10.0) / 10.0
}

fun trackDistanceM(points: List<GeoPoint>): Double {
    if (points.size < 2) return 0.0
    var total = 0.0
    for (i in 1 until points.size) total += distanceMeters(points[i - 1], points[i])
    return total
}

fun gradePercent(from: TrackElevationPoint, to: TrackElevationPoint): Double? {
    val a = from.ele ?: return null
    val b = to.ele ?: return null
    val distance = to.d - from.d
    if (!distance.isFinite() || distance < 0.5) return null
    return ((b - a) / distance) * 100.0
}

fun slopeLevel(grade: Double?): String = when {
    grade == null || !grade.isFinite() -> "unknown"
    kotlin.math.abs(grade) < 3.0 -> "flat"
    kotlin.math.abs(grade) < 8.0 -> "moderate"
    else -> "steep"
}

fun trackEwkt(points: List<GeoPoint>): String {
    val coords = points.joinToString(",") { point ->
        String.format(java.util.Locale.US, "%.6f %.6f", point.lng, point.lat)
    }
    return "SRID=4326;LINESTRING($coords)"
}
