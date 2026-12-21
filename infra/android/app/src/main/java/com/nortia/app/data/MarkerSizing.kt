package com.nortia.app.data

/**
 * Límites y cálculos compartidos para los dos tamaños de marcador:
 * - marker.scale: marcador del vehículo en mapa, navegación y maniobra.
 * - map_marker_size: marcadores de lugares guardados y POIs cercanos.
 */
object MarkerSizing {
    const val MARKER_SCALE_MIN = 0.5f
    const val MARKER_SCALE_MAX = 2.0f

    const val MAP_MARKER_SIZE_MIN = 0.5f
    const val MAP_MARKER_SIZE_MAX = 2.0f
    const val MAP_MARKER_SIZE_DEFAULT = 1.0f

    private const val VEHICLE_MARKER_BASE_ICON_SIZE = 0.34f
    private const val POI_MARKER_BASE_ICON_SIZE = 0.66f
    private const val SAVED_PLACE_BASE_RADIUS = 7f
    private const val SAVED_PLACE_BASE_ICON_SIZE = 0.72f

    fun normalizeMarkerScale(value: Float): Float =
        normalize(value, MARKER_SCALE_MIN, MARKER_SCALE_MAX, 1.0f)

    fun normalizeMapMarkerSize(value: Float): Float =
        normalize(value, MAP_MARKER_SIZE_MIN, MAP_MARKER_SIZE_MAX, MAP_MARKER_SIZE_DEFAULT)

    fun normalizeMapMarkerSize(value: Double): Float =
        normalizeMapMarkerSize(value.toFloat())

    /** Tamaño de icono del marcador del vehículo (sin multiplicar por map_marker_size). */
    fun vehicleMarkerIconSize(scale: Float): Float =
        (VEHICLE_MARKER_BASE_ICON_SIZE * normalizeMarkerScale(scale))
            .coerceIn(0.12f, 1.4f)

    /** Tamaño de icono de POIs cercanos y marcador del mapa. */
    fun poiIconSize(mapMarkerSize: Float): Float =
        (POI_MARKER_BASE_ICON_SIZE * normalizeMapMarkerSize(mapMarkerSize))
            .coerceIn(0.33f, 1.32f)

    /** Radio de los círculos de lugares guardados en el mapa (estilo anterior). */
    fun savedPlaceRadius(mapMarkerSize: Float): Float =
        (SAVED_PLACE_BASE_RADIUS * normalizeMapMarkerSize(mapMarkerSize))
            .coerceIn(3.5f, 14f)

    /** Tamaño de icono de los marcadores simbólicos de lugares guardados. */
    fun savedPlaceIconSize(mapMarkerSize: Float): Float =
        (SAVED_PLACE_BASE_ICON_SIZE * normalizeMapMarkerSize(mapMarkerSize))
            .coerceIn(0.36f, 1.44f)

    private fun normalize(value: Float, min: Float, max: Float, fallback: Float): Float {
        if (!value.isFinite()) return fallback
        val rounded = kotlin.math.round(value * 10f) / 10f
        return rounded.coerceIn(min, max)
    }
}
