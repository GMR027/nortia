package com.nortia.app.data

import kotlin.math.PI
import kotlin.math.asin
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

const val EARTH_RADIUS_M = 6_371_000.0

fun decodeValhallaShape(encoded: String, precision: Int = 6): List<GeoPoint> {
    if (encoded.isEmpty()) return emptyList()
    val factor = 10.0.pow(precision)
    val points = ArrayList<GeoPoint>()
    var index = 0
    var lat = 0L
    var lng = 0L

    while (index < encoded.length) {
        var shift = 0
        var result = 0L
        var byte: Int
        do {
            byte = encoded[index++].code - 63
            result = result or ((byte and 0x1f).toLong() shl shift)
            shift += 5
        } while (byte >= 0x20)
        lat += if ((result and 1L) != 0L) (result shr 1).inv() else (result shr 1)

        shift = 0
        result = 0L
        do {
            byte = encoded[index++].code - 63
            result = result or ((byte and 0x1f).toLong() shl shift)
            shift += 5
        } while (byte >= 0x20)
        lng += if ((result and 1L) != 0L) (result shr 1).inv() else (result shr 1)

        points.add(GeoPoint(lat = lat / factor, lng = lng / factor))
    }
    return points
}

private fun Double.toRadians(): Double = this * PI / 180.0
private fun Double.toDegrees(): Double = this * 180.0 / PI

fun distanceMeters(a: GeoPoint, b: GeoPoint): Double {
    val lat1 = a.lat.toRadians()
    val lat2 = b.lat.toRadians()
    val dLat = lat2 - lat1
    val dLng = (b.lng - a.lng).toRadians()
    val h = sin(dLat / 2) * sin(dLat / 2) + cos(lat1) * cos(lat2) * sin(dLng / 2) * sin(dLng / 2)
    return 2 * EARTH_RADIUS_M * asin(min(1.0, sqrt(h)))
}

fun bearingDegrees(a: GeoPoint, b: GeoPoint): Double {
    val lat1 = a.lat.toRadians()
    val lat2 = b.lat.toRadians()
    val dLng = (b.lng - a.lng).toRadians()
    val y = sin(dLng) * cos(lat2)
    val x = cos(lat1) * sin(lat2) - sin(lat1) * cos(lat2) * cos(dLng)
    return (atan2(y, x).toDegrees() + 360.0) % 360.0
}

fun angleDifference(a: Double, b: Double): Double = kotlin.math.abs(((a - b + 540.0) % 360.0) - 180.0)

data class ProjectionResult(val t: Double, val point: GeoPoint, val distance: Double)

/** Proyección equirectangular suficiente para distancias cortas de navegación. */
fun projectOnSegment(point: GeoPoint, a: GeoPoint, b: GeoPoint): ProjectionResult {
    val meanLat = (a.lat + b.lat + point.lat) / 3.0
    val metersPerDegLat = 111_320.0
    val metersPerDegLng = 111_320.0 * cos(meanLat.toRadians())
    val ax = 0.0
    val ay = 0.0
    val bx = (b.lng - a.lng) * metersPerDegLng
    val by = (b.lat - a.lat) * metersPerDegLat
    val px = (point.lng - a.lng) * metersPerDegLng
    val py = (point.lat - a.lat) * metersPerDegLat
    val dx = bx - ax
    val dy = by - ay
    val lengthSq = dx * dx + dy * dy
    val t = if (lengthSq <= 0.0001) 0.0 else ((px * dx + py * dy) / lengthSq).coerceIn(0.0, 1.0)
    val proj = GeoPoint(a.lat + (b.lat - a.lat) * t, a.lng + (b.lng - a.lng) * t)
    return ProjectionResult(t, proj, distanceMeters(point, proj))
}

fun formatDistance(meters: Double): String {
    return if (meters >= 1000.0) {
        val km = meters / 1000.0
        if (km >= 10.0) "${km.toInt()} km" else String.format(java.util.Locale.US, "%.1f km", km)
    } else {
        "${meters.roundToIntSafe()} m"
    }
}

fun formatDuration(seconds: Int): String {
    val mins = (seconds / 60.0).let { if (it < 1 && seconds > 0) 1 else it.toInt() }
    if (mins < 60) return "$mins min"
    val hours = mins / 60
    val rest = mins % 60
    return if (rest == 0) "$hours h" else "$hours h $rest min"
}

fun Double.roundToIntSafe(): Int = kotlin.math.round(this).toInt()
