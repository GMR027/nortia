package com.nortia.app.data

import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.max
import kotlin.math.round
import kotlin.math.roundToInt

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

const val MAX_TRACK_WAYPOINTS = 500
private const val WAYPOINT_ENDPOINT_TOLERANCE_M = 25.0

fun parseWaypoints(value: JSONArray?): List<TrackWaypoint> {
    if (value == null) return emptyList()
    val result = ArrayList<TrackWaypoint>(minOf(value.length(), MAX_TRACK_WAYPOINTS))
    for (i in 0 until minOf(value.length(), MAX_TRACK_WAYPOINTS)) {
        val item = value.optJSONObject(i) ?: continue
        val lat = item.optDouble("lat", Double.NaN)
        val lng = item.optDouble("lng", Double.NaN)
        if (!lat.isFinite() || !lng.isFinite() || lat !in -90.0..90.0 || lng !in -180.0..180.0) continue
        val label = item.optStringOrNull("label")?.trim()?.take(120)?.takeIf { it.isNotEmpty() }
        val recordedAt = item.optStringOrNull("recordedAt")
        result.add(TrackWaypoint(lat = lat, lng = lng, label = label, recordedAt = recordedAt))
    }
    return result
}

fun waypointsJson(waypoints: List<TrackWaypoint>): JSONArray {
    val array = JSONArray()
    for (waypoint in waypoints.take(MAX_TRACK_WAYPOINTS)) {
        val item = JSONObject()
            .put("lat", waypoint.lat)
            .put("lng", waypoint.lng)
        waypoint.label?.trim()?.take(120)?.takeIf { it.isNotEmpty() }?.let { item.put("label", it) }
        waypoint.recordedAt?.let { item.put("recordedAt", it) }
        array.put(item)
    }
    return array
}

/** Puntos del trazado, con el perfil de elevación como alternativa sin conexión. */
fun trackPoints(track: Track?): List<GeoPoint> {
    if (track == null) return emptyList()
    if (track.points.size >= 2) return track.points
    if (track.elevationProfile.size >= 2) return track.elevationProfile.map { GeoPoint(it.lat, it.lng) }
    return emptyList()
}

fun trackWaypoints(track: Track?): List<TrackWaypoint> = track?.waypoints ?: emptyList()

data class TrackRouteWaypoint(
    val lat: Double,
    val lng: Double,
    val label: String? = null,
)

data class TrackRouteStops(
    val origin: TrackRouteWaypoint,
    val destination: TrackRouteWaypoint,
    val stops: List<TrackRouteWaypoint>,
)

/**
 * Prepara las paradas reutilizables de un recorrido: inicio, puntos marcados
 * (hasta `maxStops`, repartidos de forma uniforme) y fin.
 */
fun trackRouteStops(track: Track?, maxStops: Int = 3): TrackRouteStops? {
    val points = trackPoints(track)
    if (points.size < 2) return null
    val first = points.first()
    val last = points.last()
    val origin = TrackRouteWaypoint(first.lat, first.lng)
    val destination = TrackRouteWaypoint(last.lat, last.lng)
    val candidates = trackWaypoints(track).filter { waypoint ->
        distanceMeters(GeoPoint(first.lat, first.lng), GeoPoint(waypoint.lat, waypoint.lng)) > WAYPOINT_ENDPOINT_TOLERANCE_M &&
            distanceMeters(GeoPoint(last.lat, last.lng), GeoPoint(waypoint.lat, waypoint.lng)) > WAYPOINT_ENDPOINT_TOLERANCE_M
    }
    var selected = candidates
    if (maxStops > 0 && candidates.size > maxStops) {
        val indexes = sortedSetOf<Int>()
        if (maxStops == 1) {
            indexes.add((candidates.size - 1) / 2)
        } else {
            for (i in 0 until maxStops) {
                indexes.add(((i.toDouble() * (candidates.size - 1)) / (maxStops - 1)).roundToInt())
            }
        }
        selected = indexes.map { candidates[it] }
    } else if (maxStops <= 0) {
        selected = emptyList()
    }
    return TrackRouteStops(
        origin = origin,
        destination = destination,
        stops = selected.map { TrackRouteWaypoint(it.lat, it.lng, it.label?.trim()?.takeIf(String::isNotEmpty)) },
    )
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
