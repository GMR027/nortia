import { lineString } from '@turf/helpers'
import length from '@turf/length'
import { distanceMeters } from '../navigation/geo'
import type {
  TrackElevationPoint,
  TrackWaypoint,
} from './types'

export type ElevationSample = {
  lng: number
  lat: number
  ele: number | null
  distanceM: number
  t?: string | null
}

export type SlopeLevel = 'flat' | 'moderate' | 'steep' | 'unknown'

const MAX_PROFILE_POINTS = 100_000
const MAX_WAYPOINTS = 500
const ASCENT_THRESHOLD_M = 2
const WAYPOINT_ENDPOINT_TOLERANCE_M = 25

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

export function parseWaypoints(value: unknown): TrackWaypoint[] {
  if (!Array.isArray(value)) return []

  return value
    .slice(0, MAX_WAYPOINTS)
    .map((item): TrackWaypoint | null => {
      if (!item || typeof item !== 'object') return null
      const row = item as Record<string, unknown>
      const lat = Number(row.lat)
      const lng = Number(row.lng)
      if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180
      ) {
        return null
      }

      const waypoint: TrackWaypoint = { lat, lng }
      if (typeof row.label === 'string' && row.label.trim()) {
        waypoint.label = row.label.trim().slice(0, 120)
      }
      if (
        typeof row.recordedAt === 'string' &&
        !Number.isNaN(new Date(row.recordedAt).getTime())
      ) {
        waypoint.recordedAt = row.recordedAt
      }
      return waypoint
    })
    .filter((item): item is TrackWaypoint => item !== null)
}

export type TrackGeometrySource = {
  points?: Array<[number, number]>
  elevationProfile?: TrackElevationPoint[] | null
  elevation_profile?: TrackElevationPoint[] | null
  waypoints?: TrackWaypoint[] | null
}

/** Puntos [lng, lat] del trazado, con el perfil como alternativa sin conexión. */
export function trackPointsFromTrack(
  track: TrackGeometrySource | null | undefined,
): Array<[number, number]> {
  if (!track) return []

  const profile = track.elevationProfile?.length
    ? track.elevationProfile
    : parseElevationProfile(track.elevation_profile)
  if (profile.length >= 2) {
    return profile.map((point) => [point.lng, point.lat])
  }

  const points = Array.isArray(track.points) ? track.points : []
  const validPoints = points.filter(
    (point) =>
      Array.isArray(point) &&
      Number.isFinite(point[0]) &&
      Number.isFinite(point[1]),
  )
  if (validPoints.length >= 2) return validPoints

  return (track.waypoints ?? []).map((point) => [point.lng, point.lat])
}

export function trackWaypointsFromTrack(
  track: TrackGeometrySource | null | undefined,
): TrackWaypoint[] {
  return parseWaypoints(track?.waypoints)
}

export type TrackBounds = {
  minLng: number
  minLat: number
  maxLng: number
  maxLat: number
}

export function trackBounds(
  points: Array<[number, number]>,
): TrackBounds | null {
  if (points.length === 0) return null

  let minLng = Infinity
  let minLat = Infinity
  let maxLng = -Infinity
  let maxLat = -Infinity
  for (const [lng, lat] of points) {
    if (lng < minLng) minLng = lng
    if (lng > maxLng) maxLng = lng
    if (lat < minLat) minLat = lat
    if (lat > maxLat) maxLat = lat
  }

  return { minLng, minLat, maxLng, maxLat }
}

export type TrackRouteWaypoint = {
  lat: number
  lng: number
  label: string | null
}

export type TrackRouteStops = {
  origin: TrackRouteWaypoint
  destination: TrackRouteWaypoint
  stops: TrackRouteWaypoint[]
}

/**
 * Prepara las paradas reutilizables de un recorrido: inicio, puntos
 * marcados (hasta `maxStops`, repartidos de forma uniforme) y fin.
 */
export function trackRouteStops(
  track: TrackGeometrySource | null | undefined,
  maxStops = 3,
): TrackRouteStops | null {
  const points = trackPointsFromTrack(track)
  if (points.length < 2) return null

  const [firstLng, firstLat] = points[0]
  const [lastLng, lastLat] = points[points.length - 1]
  const origin = { lat: firstLat, lng: firstLng, label: null as string | null }
  const destination = {
    lat: lastLat,
    lng: lastLng,
    label: null as string | null,
  }

  const waypoints = trackWaypointsFromTrack(track).filter((waypoint) => {
    const nearStart =
      distanceMeters(
        { lat: waypoint.lat, lng: waypoint.lng },
        { lat: firstLat, lng: firstLng },
      ) <= WAYPOINT_ENDPOINT_TOLERANCE_M
    const nearEnd =
      distanceMeters(
        { lat: waypoint.lat, lng: waypoint.lng },
        { lat: lastLat, lng: lastLng },
      ) <= WAYPOINT_ENDPOINT_TOLERANCE_M
    return !nearStart && !nearEnd
  })

  let selected = waypoints
  if (maxStops > 0 && waypoints.length > maxStops) {
    const indexes = new Set<number>()
    if (maxStops === 1) {
      indexes.add(Math.floor((waypoints.length - 1) / 2))
    } else {
      for (let i = 0; i < maxStops; i += 1) {
        indexes.add(Math.round((i * (waypoints.length - 1)) / (maxStops - 1)))
      }
    }
    selected = [...indexes]
      .sort((a, b) => a - b)
      .map((index) => waypoints[index])
  }

  return {
    origin,
    destination,
    stops: selected.map((waypoint) => ({
      lat: waypoint.lat,
      lng: waypoint.lng,
      label: waypoint.label?.trim() || null,
    })),
  }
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

const MAX_FIX_ACCURACY_M = 50
const MAX_FIX_AGE_MS = 10_000
const MAX_SPEED_MPS = 90

/** Descarta lecturas viejas o imprecisas: inflan la distancia del recorrido. */
export function isUsableFix(accuracyM: number, ageMs: number): boolean {
  return (
    (!Number.isFinite(accuracyM) || accuracyM <= MAX_FIX_ACCURACY_M) &&
    ageMs <= MAX_FIX_AGE_MS
  )
}

/** Paso mínimo para sumar un punto: el temblor del GPS crece con su error. */
export function minimumStepM(accuracyM: number): number {
  const accuracy = Number.isFinite(accuracyM) ? accuracyM : 0
  return Math.min(12, Math.max(2, accuracy * 0.4))
}

/** Un salto imposible entre dos lecturas es un error del GPS. */
export function isPlausibleStep(stepM: number, elapsedMs: number): boolean {
  return stepM <= MAX_SPEED_MPS * Math.max(1, elapsedMs / 1_000)
}
