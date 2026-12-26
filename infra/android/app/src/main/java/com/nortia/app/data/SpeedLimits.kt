package com.nortia.app.data

import org.json.JSONObject

/** Un tramo de `trace_attributes`, con índices sobre la ruta completa. */
data class SpeedLimitEdge(val beginIndex: Int, val endIndex: Int, val limitKmh: Int)

data class SpeedLimitSpan(val beginDistance: Double, val endDistance: Double, val limitKmh: Int)

/** Límites de velocidad de la ruta (misma lógica que `speedLimit.ts` en la web). */
object SpeedLimits {
    /** Margen antes de avisar de que se supera el límite. */
    const val TOLERANCE_KMH = 5
    private const val MAX_PLAUSIBLE_KMH = 200

    /** Lee los tramos con límite conocido. Sin dato no se estima ninguno. */
    fun parse(response: JSONObject, baseIndex: Int): List<SpeedLimitEdge> {
        val edges = response.optJSONArray("edges") ?: return emptyList()
        return (0 until edges.length()).mapNotNull { index ->
            val edge = edges.optJSONObject(index) ?: return@mapNotNull null
            // Valhalla devuelve “unlimited” cuando la vía no tiene límite.
            val limit = (edge.opt("speed_limit") as? Number)?.toInt() ?: return@mapNotNull null
            if (limit !in 1..MAX_PLAUSIBLE_KMH) return@mapNotNull null
            if (!edge.has("begin_shape_index") || !edge.has("end_shape_index")) return@mapNotNull null
            SpeedLimitEdge(
                beginIndex = baseIndex + edge.optInt("begin_shape_index"),
                endIndex = baseIndex + edge.optInt("end_shape_index"),
                limitKmh = limit,
            )
        }
    }

    fun spans(route: NavigationRoute, edges: List<SpeedLimitEdge>): List<SpeedLimitSpan> {
        val spans = ArrayList<SpeedLimitSpan>()
        for (edge in edges) {
            val begin = route.cumulative.getOrNull(edge.beginIndex) ?: continue
            val end = route.cumulative.getOrNull(edge.endIndex.coerceAtMost(route.cumulative.lastIndex)) ?: continue
            if (end <= begin) continue
            val previous = spans.lastOrNull()
            if (previous != null && previous.limitKmh == edge.limitKmh && previous.endDistance == begin) {
                spans[spans.lastIndex] = previous.copy(endDistance = end)
            } else {
                spans.add(SpeedLimitSpan(begin, end, edge.limitKmh))
            }
        }
        return spans
    }

    /** Límite en este punto de la ruta; `null` si no se conoce. */
    fun at(spans: List<SpeedLimitSpan>, distanceAlong: Double): Int? =
        spans.firstOrNull { distanceAlong >= it.beginDistance && distanceAlong < it.endDistance }?.limitKmh

    fun isOver(speedKmh: Int, limitKmh: Int?): Boolean =
        limitKmh != null && speedKmh > limitKmh + TOLERANCE_KMH
}
