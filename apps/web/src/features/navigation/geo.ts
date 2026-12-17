export type LatLng = {
  lat: number
  lng: number
}

/** [longitud, latitud], el orden que usa MapLibre. */
export type LngLat = [number, number]

const EARTH_RADIUS_M = 6_371_000

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180
}

export function toDegrees(radians: number): number {
  return (radians * 180) / Math.PI
}

export function distanceMeters(a: LatLng, b: LatLng): number {
  const lat1 = toRadians(a.lat)
  const lat2 = toRadians(b.lat)
  const deltaLat = lat2 - lat1
  const deltaLng = toRadians(b.lng - a.lng)

  const h =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLng / 2) ** 2

  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Rumbo inicial de a hacia b, en grados desde el norte. */
export function bearingDegrees(a: LatLng, b: LatLng): number {
  const lat1 = toRadians(a.lat)
  const lat2 = toRadians(b.lat)
  const deltaLng = toRadians(b.lng - a.lng)

  const y = Math.sin(deltaLng) * Math.cos(lat2)
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(deltaLng)

  return (toDegrees(Math.atan2(y, x)) + 360) % 360
}

/**
 * Convierte un rumbo geográfico a grados de pantalla para un mapa rotado.
 * Los overlays HTML/SVG no giran junto con MapLibre, así que hay que restar
 * el bearing de la cámara al rumbo GPS para que el marcador siga la calle
 * que se ve vertical en pantalla.
 */
export function bearingRelativeToMap(
  heading: number,
  mapBearing: number,
): number {
  if (!Number.isFinite(heading) || !Number.isFinite(mapBearing)) return 0
  return ((heading - mapBearing + 540) % 360) - 180
}

/** Diferencia absoluta entre dos rumbos, entre 0 y 180 grados. */
export function angleDifference(a: number, b: number): number {
  return Math.abs(((a - b + 540) % 360) - 180)
}

export type SegmentProjection = {
  /** Posición relativa dentro del segmento, de 0 a 1. */
  t: number
  point: LatLng
  distance: number
}

/**
 * Proyecta un punto sobre un segmento.
 * Usa una aproximación equirectangular, suficiente para una ciudad.
 */
export function projectOnSegment(
  point: LatLng,
  a: LatLng,
  b: LatLng,
): SegmentProjection {
  const latRef = toRadians((a.lat + b.lat + point.lat) / 3)
  const metersPerLng = EARTH_RADIUS_M * Math.cos(latRef) * (Math.PI / 180)
  const metersPerLat = EARTH_RADIUS_M * (Math.PI / 180)

  const x = (lng: number) => lng * metersPerLng
  const y = (lat: number) => lat * metersPerLat

  const ax = x(a.lng)
  const ay = y(a.lat)
  const bx = x(b.lng)
  const by = y(b.lat)
  const px = x(point.lng)
  const py = y(point.lat)

  const dx = bx - ax
  const dy = by - ay
  const lengthSq = dx * dx + dy * dy

  const rawT =
    lengthSq === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / lengthSq
  const t = clamp(rawT, 0, 1)

  const closestX = ax + t * dx
  const closestY = ay + t * dy

  return {
    t,
    point: {
      lat: a.lat + (b.lat - a.lat) * t,
      lng: a.lng + (b.lng - a.lng) * t,
    },
    distance: Math.hypot(px - closestX, py - closestY),
  }
}
