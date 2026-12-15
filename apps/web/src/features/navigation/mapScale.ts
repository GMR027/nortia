export type MapScale = {
  /** Longitud real de la barra en metros. */
  meters: number
  /** Valor legible para mostrar (en m o km). */
  value: number
  unit: 'm' | 'km'
  /** Ancho de la barra en píxeles CSS. */
  widthPx: number
}

const EARTH_CIRCUMFERENCE_METERS = 40_075_016.686
const TILE_SIZE_PX = 256

/** Metros de terreno por píxel en el mapa de Mercator. */
export function metersPerPixel(zoom: number, latitude: number): number {
  const safeZoom = Math.min(24, Math.max(0, Number.isFinite(zoom) ? zoom : 16))
  const safeLatitude = Math.min(
    85,
    Math.max(-85, Number.isFinite(latitude) ? latitude : 0),
  )

  return (
    (EARTH_CIRCUMFERENCE_METERS *
      Math.cos((safeLatitude * Math.PI) / 180)) /
    (TILE_SIZE_PX * 2 ** safeZoom)
  )
}

/**
 * Calcula la barra de escala como los navegadores clásicos: elige una
 * distancia redonda (1, 2 o 5 × 10^n) que quepa en el ancho máximo.
 */
export function scaleBarFor(
  zoom: number,
  latitude: number,
  maxWidthPx = 84,
): MapScale {
  const mpp = metersPerPixel(zoom, latitude)
  const maxMeters = Math.max(mpp * maxWidthPx, 1e-9)
  const base = 10 ** Math.floor(Math.log10(maxMeters))
  let meters = base

  for (const step of [2, 5]) {
    const candidate = step * base
    if (candidate <= maxMeters) meters = candidate
  }

  const isKilometers = meters >= 1000
  return {
    meters,
    value: isKilometers ? meters / 1000 : meters,
    unit: isKilometers ? 'km' : 'm',
    widthPx: meters / mpp,
  }
}
