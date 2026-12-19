package com.nortia.app.map

import com.nortia.app.data.BBox
import com.nortia.app.data.GeoPoint
import com.nortia.app.data.distanceMeters
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow

/**
 * Estilo y animación de la línea de ruta en el mapa principal.
 * Comparte la paleta y el patrón de la vista de maniobra: halo oscuro, borde
 * blanco, núcleo azul más grueso y guiones claros que avanzan por dentro.
 */
internal object RouteLineStyle {
    const val CORE_COLOR = "#1D4ED8"
    const val CASING_COLOR = "#F8FCFF"
    const val HALO_COLOR = "#102746"
    const val FLOW_COLOR = "#C8EEFF"

    const val CORE_WIDTH = 9f
    const val CASING_WIDTH = 15f
    const val HALO_WIDTH = 18f
    const val FLOW_WIDTH = 2.4f

    const val HALO_OPACITY = 0.74f
    const val CASING_OPACITY = 0.97f
    const val FLOW_OPACITY = 0.82f

    const val DASH_LENGTH_PX = 9f
    const val DASH_GAP_PX = 15f
    const val FLOW_SPEED_PX_PER_SECOND = 18f
    const val FRAME_MS = 50L

    private const val EARTH_CIRCUMFERENCE_M = 40_075_016.686
    private const val TILE_SIZE = 512.0

    /** Metros por píxel de estilo a un zoom y latitud dados. */
    fun metersPerScreenPixel(zoom: Double, latitude: Double): Double {
        val latitudeFactor = cos(Math.toRadians(latitude)).coerceAtLeast(0.05)
        return EARTH_CIRCUMFERENCE_M * latitudeFactor / (TILE_SIZE * 2.0.pow(zoom))
    }

    /** Avance del patrón en píxeles de estilo, cíclico sobre un guion + hueco. */
    fun phasePixels(elapsedMs: Long): Float {
        val cycle = DASH_LENGTH_PX + DASH_GAP_PX
        val seconds = elapsedMs.coerceAtLeast(0L) / 1000f
        return (seconds * FLOW_SPEED_PX_PER_SECOND) % cycle
    }
}

/** Geometría de ruta con distancias acumuladas para muestrear guiones animados. */
internal class RoutePolyline(points: List<GeoPoint>) {
    val points: List<GeoPoint> = points.toList()
    val cumulativeMeters: DoubleArray
    val totalMeters: Double

    init {
        val distances = DoubleArray(this.points.size)
        var total = 0.0
        for (index in 1 until this.points.size) {
            total += distanceMeters(this.points[index - 1], this.points[index])
            distances[index] = total
        }
        cumulativeMeters = distances
        totalMeters = total
    }
}

/**
 * Genera el GeoJSON de guiones visibles de la ruta para un instante del ciclo.
 * Los guiones se recortan a los límites visibles para no cargar tramos lejanos.
 */
internal fun buildRouteDashGeoJson(
    polyline: RoutePolyline,
    phaseMeters: Double,
    dashMeters: Double,
    gapMeters: Double,
    bounds: BBox?,
): String {
    val points = polyline.points
    if (points.size < 2 || polyline.totalMeters <= 0.0) return EMPTY_COLLECTION
    if (!dashMeters.isFinite() || !gapMeters.isFinite() || dashMeters <= 0.0 || gapMeters <= 0.0) {
        return EMPTY_COLLECTION
    }

    val cycle = dashMeters + gapMeters
    val phase = ((phaseMeters % cycle) + cycle) % cycle
    val west: Double
    val south: Double
    val east: Double
    val north: Double
    if (bounds != null) {
        val lngPad = (bounds.east - bounds.west).coerceAtLeast(0.0) * 0.04
        val latPad = (bounds.north - bounds.south).coerceAtLeast(0.0) * 0.04
        west = bounds.west - lngPad
        east = bounds.east + lngPad
        south = bounds.south - latPad
        north = bounds.north + latPad
    } else {
        west = Double.NEGATIVE_INFINITY
        south = Double.NEGATIVE_INFINITY
        east = Double.POSITIVE_INFINITY
        north = Double.POSITIVE_INFINITY
    }

    val lines = JSONArray()
    for (index in 0 until points.size - 1) {
        val a = points[index]
        val b = points[index + 1]
        val segmentStart = polyline.cumulativeMeters[index]
        val segmentEnd = polyline.cumulativeMeters[index + 1]
        val segmentLength = segmentEnd - segmentStart
        if (segmentLength <= 0.001) continue

        if (bounds != null) {
            val segWest = min(a.lng, b.lng)
            val segEast = max(a.lng, b.lng)
            val segSouth = min(a.lat, b.lat)
            val segNorth = max(a.lat, b.lat)
            if (segEast < west || segWest > east || segNorth < south || segSouth > north) {
                continue
            }
        }

        var k = floor((segmentStart - phase) / cycle).toLong() - 1L
        while (true) {
            val dashStart = phase + k * cycle
            if (dashStart >= segmentEnd) break
            val dashEnd = dashStart + dashMeters
            if (dashEnd > segmentStart + 0.001) {
                val from = max(dashStart, segmentStart)
                val to = min(dashEnd, segmentEnd)
                if (to - from > 0.02) {
                    val t1 = ((from - segmentStart) / segmentLength).toFloat().coerceIn(0f, 1f)
                    val t2 = ((to - segmentStart) / segmentLength).toFloat().coerceIn(0f, 1f)
                    val p1Lng = a.lng + (b.lng - a.lng) * t1
                    val p1Lat = a.lat + (b.lat - a.lat) * t1
                    val p2Lng = a.lng + (b.lng - a.lng) * t2
                    val p2Lat = a.lat + (b.lat - a.lat) * t2
                    val p1Visible = p1Lng in west..east && p1Lat in south..north
                    val p2Visible = p2Lng in west..east && p2Lat in south..north
                    if (p1Visible || p2Visible) {
                        val line = JSONArray()
                        line.put(JSONArray().put(p1Lng).put(p1Lat))
                        line.put(JSONArray().put(p2Lng).put(p2Lat))
                        lines.put(line)
                    }
                }
            }
            k += 1L
        }
    }

    if (lines.length() == 0) return EMPTY_COLLECTION
    val geometry = JSONObject()
        .put("type", "MultiLineString")
        .put("coordinates", lines)
    val feature = JSONObject()
        .put("type", "Feature")
        .put("geometry", geometry)
        .put("properties", JSONObject())
    return JSONObject()
        .put("type", "FeatureCollection")
        .put("features", JSONArray().put(feature))
        .toString()
}

private const val EMPTY_COLLECTION = "{\"type\":\"FeatureCollection\",\"features\":[]}"
