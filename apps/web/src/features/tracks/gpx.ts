import GPX, {
  type GpxTrack,
  type GpxTrackSegment,
  type GpxWaypoint,
} from 'gpx-parser-builder'
import { distanceMeters } from '../navigation/geo'
import { ascentMeters } from './trackGeometry'
import { parseWaypoints } from './trackGeometry'
import type {
  RecordedTrack,
  TrackElevationPoint,
  TrackMode,
  TrackWaypoint,
} from './types'

export const MAX_GPX_POINTS = 100_000

export type GpxErrorCode =
  | 'gpxInvalid'
  | 'gpxNoTrack'
  | 'gpxTooManyPoints'
  | 'gpxNoPoints'

export class GpxError extends Error {
  code: GpxErrorCode

  constructor(code: GpxErrorCode) {
    super(code)
    this.name = 'GpxError'
    this.code = code
  }
}

export type ImportedGpx = {
  name: string
  mode: TrackMode
  pointCount: number
  recorded: RecordedTrack
}

export type GpxTrackData = {
  name: string
  mode: TrackMode
  startedAt: string
  endedAt: string | null
  distanceM: number
  durationS: number
  elevationProfile: TrackElevationPoint[]
  waypoints?: TrackWaypoint[]
}

function arrayOf<T>(value: T | T[] | undefined): T[] {
  if (!value) return []
  return Array.isArray(value) ? value : [value]
}

function parseCoordinate(point: GpxWaypoint): {
  lng: number
  lat: number
} | null {
  const lat = Number(point.$?.lat)
  const lng = Number(point.$?.lon)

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

  return { lng, lat }
}

function parseElevation(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const elevation = Number(value)
  return Number.isFinite(elevation) ? elevation : null
}

function parseTime(value: Date | string | undefined): string | null {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

export function validateGpxPointCount(count: number): GpxErrorCode | null {
  if (count > MAX_GPX_POINTS) return 'gpxTooManyPoints'
  return null
}

export function modeFromGpxType(type: string | undefined): TrackMode {
  const value = (type ?? '').toLowerCase()

  if (value.includes('ebike') || value.includes('e-bike')) return 'ebike'
  if (value.includes('truck')) return 'truck'
  if (value.includes('bike') || value.includes('cycl') || value.includes('bicycle')) {
    return 'bike'
  }
  if (value.includes('car') || value.includes('driv')) return 'car'
  if (value.includes('walk') || value.includes('hike') || value.includes('foot')) {
    return 'walk'
  }

  return 'walk'
}

export function gpxTypeForMode(mode: TrackMode): string {
  if (mode === 'bike' || mode === 'ebike') return 'cycling'
  if (mode === 'car') return 'driving'
  if (mode === 'truck') return 'truck'
  return 'walking'
}

function trackPointCount(track: GpxTrack): number {
  return arrayOf(track.trkseg).reduce(
    (total, segment) => total + arrayOf(segment.trkpt).length,
    0,
  )
}

function fileBaseName(fileName: string): string {
  return fileName.replace(/\.gpx$/i, '').trim()
}

function parseGpxWaypoints(points: GpxWaypoint[] | undefined): TrackWaypoint[] {
  const waypoints: TrackWaypoint[] = []

  for (const point of arrayOf<GpxWaypoint>(points)) {
    const coordinate = parseCoordinate(point)
    if (!coordinate) continue
    const label =
      typeof point.name === 'string' && point.name.trim()
        ? point.name.trim().slice(0, 120)
        : null
    const recordedAt = parseTime(point.time)
    const waypoint: TrackWaypoint = { ...coordinate }
    if (label) waypoint.label = label
    if (recordedAt) waypoint.recordedAt = recordedAt
    waypoints.push(waypoint)
    if (waypoints.length >= 500) break
  }

  return waypoints
}

function importTrack(
  track: GpxTrack,
  metadataName: string | undefined,
  fileName: string,
  waypoints: TrackWaypoint[],
): ImportedGpx {
  const profile: TrackElevationPoint[] = []
  const points: Array<[number, number]> = []
  let distance = 0

  for (const segment of arrayOf<GpxTrackSegment>(track.trkseg)) {
    let previous: { lng: number; lat: number } | null = null

    for (const point of arrayOf<GpxWaypoint>(segment.trkpt)) {
      const coordinate = parseCoordinate(point)
      if (!coordinate) continue

      if (previous) {
        distance += distanceMeters(previous, coordinate)
      }

      const elevation = parseElevation(point.ele)
      const time = parseTime(point.time)
      const profilePoint: TrackElevationPoint = {
        ...coordinate,
        ele: elevation,
        d: distance,
      }
      if (time) profilePoint.t = time

      profile.push(profilePoint)
      points.push([coordinate.lng, coordinate.lat])
      previous = coordinate
    }
  }

  if (points.length < 2) throw new GpxError('gpxNoPoints')

  const firstTime = profile.find((point) => point.t)?.t ?? null
  const lastTime = [...profile].reverse().find((point) => point.t)?.t ?? null
  const startedAt = firstTime ?? new Date().toISOString()
  const endedAt = lastTime ?? startedAt
  const durationS =
    firstTime && lastTime
      ? Math.max(
          0,
          Math.round(
            (new Date(lastTime).getTime() - new Date(firstTime).getTime()) /
              1000,
          ),
        )
      : 0
  const name =
    (track.name ?? '').trim() ||
    (metadataName ?? '').trim() ||
    fileBaseName(fileName) ||
    'Recorrido GPX'

  return {
    name: name.slice(0, 80),
    mode: modeFromGpxType(track.type),
    pointCount: points.length,
    recorded: {
      startedAt,
      endedAt,
      distanceM: profile[profile.length - 1]?.d ?? distance,
      ascentM: ascentMeters(profile),
      durationS,
      points,
      elevationProfile: profile,
      waypoints,
    },
  }
}

/** Parsea un GPX y devuelve el primer track con puntos suficientes. */
export function parseGpx(text: string, fileName = 'recorrido.gpx'): ImportedGpx {
  let gpx: GPX | null

  try {
    gpx = GPX.parse(text)
  } catch {
    throw new GpxError('gpxInvalid')
  }

  if (!gpx) throw new GpxError('gpxInvalid')

  const tracks = arrayOf<GpxTrack>(gpx.trk)
  if (tracks.length === 0) throw new GpxError('gpxNoTrack')

  const pointCount = tracks.reduce(
    (total, track) => total + trackPointCount(track),
    0,
  )
  const countError = validateGpxPointCount(pointCount)
  if (countError) throw new GpxError(countError)

  const waypoints = parseGpxWaypoints(gpx.wpt)

  for (const track of tracks) {
    try {
      return importTrack(track, gpx.metadata?.name, fileName, waypoints)
    } catch (error) {
      if (!(error instanceof GpxError) || error.code !== 'gpxNoPoints') {
        throw error
      }
    }
  }

  throw new GpxError('gpxNoPoints')
}

function validProfile(track: GpxTrackData): TrackElevationPoint[] {
  return track.elevationProfile.filter(
    (point) =>
      Number.isFinite(point.lng) &&
      Number.isFinite(point.lat) &&
      point.lat >= -90 &&
      point.lat <= 90 &&
      point.lng >= -180 &&
      point.lng <= 180,
  )
}

function isoOrNull(value: string | null | undefined): string | null {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

/** Construye el GPX 1.1 con metadata, elevación y tiempo por punto. */
export function exportGpx(track: GpxTrackData): string {
  const profile = validProfile(track)
  if (profile.length < 2) throw new GpxError('gpxNoPoints')

  const startISO = isoOrNull(track.startedAt) ?? new Date().toISOString()
  const startMs = new Date(startISO).getTime()
  const fallbackDurationMs =
    track.durationS > 0
      ? track.durationS * 1000
      : track.endedAt
        ? Math.max(0, (new Date(track.endedAt).getTime() - startMs) || 0)
        : 0
  const totalDistance = Math.max(
    profile[profile.length - 1]?.d ?? 0,
    track.distanceM,
  )

  const trkpt = profile.map((point, index) => {
    const fraction =
      totalDistance > 0
        ? Math.min(1, Math.max(0, point.d / totalDistance))
        : profile.length > 1
          ? index / (profile.length - 1)
          : 0
    const time =
      isoOrNull(point.t) ??
      new Date(startMs + fraction * fallbackDurationMs).toISOString()

    const waypoint: GpxWaypoint = {
      $: { lat: point.lat, lon: point.lng },
    }
    if (point.ele !== null) waypoint.ele = point.ele
    waypoint.time = time
    return waypoint
  })

  const wpt = parseWaypoints(track.waypoints).map((point) => {
    const waypoint: GpxWaypoint = {
      $: { lat: point.lat, lon: point.lng },
    }
    if (point.label) waypoint.name = point.label
    const time = isoOrNull(point.recordedAt)
    if (time) waypoint.time = time
    return waypoint
  })

  const gpx = new GPX({
    metadata: {
      name: track.name,
      time: new Date(startISO),
    },
    ...(wpt.length ? { wpt } : {}),
    trk: [
      {
        name: track.name,
        type: gpxTypeForMode(track.mode),
        trkseg: [{ trkpt }],
      },
    ],
  })

  return gpx.toString({
    format: true,
    suppressEmptyNode: true,
  })
}

export function gpxFileName(name: string): string {
  const base = name
    .replace(/\.gpx$/i, '')
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/^\.+$/, '')
    .slice(0, 80)

  return `${base || 'recorrido'}.gpx`
}

export function downloadGpx(content: string, fileName: string): void {
  const blob = new Blob([content], {
    type: 'application/gpx+xml;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}
