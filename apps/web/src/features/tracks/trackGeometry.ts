import { lineString } from '@turf/helpers'
import length from '@turf/length'
import type { TrackElevationPoint } from './types'

export type ElevationSample = {
  lng: number
  lat: number
  ele: number | null
  distanceM: number
  t?: string | null
}

export type SlopeLevel = 'flat' | 'moderate' | 'steep' | 'unknown'

const MAX_PROFILE_POINTS = 100_000
const ASCENT_THRESHOLD_M = 2

export function buildElevationProfile(
  samples: ElevationSample[],
): TrackElevationPoint[] {
  return samples.map((sample) => {
    const point: TrackElevationPoint = {
      lng: sample.lng,
      lat: sample.lat,
      ele:
        sample.ele !== null && Number.isFinite(sample.ele)
          ? Math.round(sample.ele * 10) / 10
          : null,
      d: Math.max(0, Math.round(sample.distanceM * 10) / 10),
    }

    if (sample.t) point.t = sample.t
    return point
  })
}

export function parseElevationProfile(value: unknown): TrackElevationPoint[] {
  if (!Array.isArray(value)) return []

  return value
    .slice(0, MAX_PROFILE_POINTS)
    .map((item): TrackElevationPoint | null => {
      if (!item || typeof item !== 'object') return null
      const row = item as Record<string, unknown>
      const lng = Number(row.lng)
      const lat = Number(row.lat)
      const d = Number(row.d)
      const ele =
        row.ele === null || row.ele === undefined ? null : Number(row.ele)
      const t =
        typeof row.t === 'string' &&
        !Number.isNaN(new Date(row.t).getTime())
          ? row.t
          : null

      if (
        !Number.isFinite(lng) ||
        !Number.isFinite(lat) ||
        !Number.isFinite(d) ||
        (ele !== null && !Number.isFinite(ele))
      ) {
        return null
      }

      const point: TrackElevationPoint = {
        lng,
        lat,
        ele,
        d: Math.max(0, d),
      }
      if (t) point.t = t
      return point
    })
    .filter((item): item is TrackElevationPoint => item !== null)
}

/** Construye el LineString con Turf para guardarlo como EWKT en PostGIS. */
export function trackEwkt(points: Array<[number, number]>): string {
  const line = lineString(points)
  const coordinates = line.geometry.coordinates
    .map(([lng, lat]) => `${lng.toFixed(6)} ${lat.toFixed(6)}`)
    .join(',')

  return `SRID=4326;LINESTRING(${coordinates})`
}

/** Distancia horizontal en metros calculada por Turf. */
export function trackDistanceM(points: Array<[number, number]>): number {
  if (points.length < 2) return 0

  try {
    return length(lineString(points), { units: 'meters' })
  } catch {
    return 0
  }
}

/** Desnivel positivo con histéresis para no sumar el ruido del GPS. */
export function ascentMeters(profile: TrackElevationPoint[]): number {
  const elevations = profile
    .map((point) => point.ele)
    .filter((ele): ele is number => ele !== null && Number.isFinite(ele))

  if (elevations.length < 2) return 0

  let last = elevations[0]
  let ascent = 0

  for (const elevation of elevations.slice(1)) {
    const difference = elevation - last
    if (difference >= ASCENT_THRESHOLD_M) {
      ascent += difference
      last = elevation
    } else if (difference <= -ASCENT_THRESHOLD_M) {
      last = elevation
    }
  }

  return Math.round(ascent * 10) / 10
}

export function gradePercent(
  from: Pick<TrackElevationPoint, 'ele' | 'd'>,
  to: Pick<TrackElevationPoint, 'ele' | 'd'>,
): number | null {
  if (from.ele === null || to.ele === null) return null

  const distance = to.d - from.d
  if (!Number.isFinite(distance) || distance < 0.5) return null

  return ((to.ele - from.ele) / distance) * 100
}

/** Color de pendiente: verde para llano, ámbar para moderado y rojo para fuerte. */
export function slopeLevel(grade: number | null): SlopeLevel {
  if (grade === null || !Number.isFinite(grade)) return 'unknown'

  const absolute = Math.abs(grade)
  if (absolute < 3) return 'flat'
  if (absolute < 8) return 'moderate'
  return 'steep'
}

export function slopeColor(level: SlopeLevel): string {
  if (level === 'flat') return 'var(--nortia-color-success)'
  if (level === 'moderate') return 'var(--nortia-color-warning)'
  if (level === 'steep') return 'var(--nortia-color-danger)'
  return 'var(--nortia-color-map-muted)'
}

/** Normaliza puntos geográficos a un viewBox SVG. */
export function normalizeTrackPoints(
  profile: TrackElevationPoint[],
  width = 800,
  height = 360,
  padding = 40,
): Array<{ x: number; y: number }> {
  if (profile.length === 0) return []

  const lngs = profile.map((point) => point.lng)
  const lats = profile.map((point) => point.lat)
  const minLng = Math.min(...lngs)
  const maxLng = Math.max(...lngs)
  const minLat = Math.min(...lats)
  const maxLat = Math.max(...lats)
  const spanLng = maxLng - minLng || 1e-6
  const spanLat = maxLat - minLat || 1e-6
  const scale = Math.min(
    (width - padding * 2) / spanLng,
    (height - padding * 2) / spanLat,
  )
  const offsetX = (width - spanLng * scale) / 2
  const offsetY = (height - spanLat * scale) / 2

  return profile.map((point) => ({
    x: offsetX + (point.lng - minLng) * scale,
    y: height - offsetY - (point.lat - minLat) * scale,
  }))
}
