export const MAP_MARKER_SIZE_MIN = 0.5
export const MAP_MARKER_SIZE_MAX = 2
export const MAP_MARKER_SIZE_DEFAULT = 1

/**
 * Limpia el tamaño de los marcadores de lugares (guardados y POI).
 * Acepta números o cadenas numéricas de la base y redondea a décimas.
 */
export function normalizeMapMarkerSize(value: unknown): number {
  const numeric =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim() !== ''
        ? Number(value)
        : Number.NaN

  if (!Number.isFinite(numeric)) return MAP_MARKER_SIZE_DEFAULT

  return Math.min(
    MAP_MARKER_SIZE_MAX,
    Math.max(MAP_MARKER_SIZE_MIN, Math.round(numeric * 10) / 10),
  )
}
