import { createStore, get, set } from 'idb-keyval'
import { distanceMeters, projectOnSegment, type LatLng } from './geo'
import type { CorridorSegmentInput } from './routeCorridor'

const configuredEndpoint = import.meta.env.VITE_OVERPASS_URL?.trim()

/**
 * overpass-api.de responde mejor para consultas de nodos; maps.mail.ru queda
 * como respaldo. Se puede cambiar con VITE_OVERPASS_URL.
 */
const SIGNAL_ENDPOINTS = configuredEndpoint
  ? [configuredEndpoint]
  : [
      'https://overpass-api.de/api/interpreter',
      'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
    ]

export type TrafficSignal = {
  id: string
  lng: number
  lat: number
}

export type TrafficSignalBBox = [number, number, number, number]

const CACHE_TTL_MS = 24 * 60 * 60 * 1000
const QUANTIZE_STEP = 0.004
const store = createStore('nortia-navigation-cache', 'v1')
const memoryCache = new Map<
  string,
  { fetchedAt: number; signals: TrafficSignal[] }
>()

function formatCoordinate(value: number): string {
  return Number(value.toFixed(6)).toString()
}

export function buildTrafficSignalQuery(bbox: TrafficSignalBBox): string {
  const [west, south, east, north] = bbox
  const bounds = [
    formatCoordinate(south),
    formatCoordinate(west),
    formatCoordinate(north),
    formatCoordinate(east),
  ].join(',')
  // OSM mapea los semáforos con varias etiquetas según el país.
  return `[out:json][timeout:15];\n(\n  node["highway"="traffic_signals"](${bounds});\n  node["crossing"="traffic_signals"](${bounds});\n  node["crossing:signals"="yes"](${bounds});\n  node["traffic_signals"="yes"](${bounds});\n);\nout body;`
}

export function parseTrafficSignalsResponse(
  response: unknown,
): TrafficSignal[] {
  if (!response || typeof response !== 'object') return []
  const elements = (response as { elements?: unknown }).elements
  if (!Array.isArray(elements)) return []

  const signals: TrafficSignal[] = []
  const seen = new Set<string>()

  for (const raw of elements) {
    if (!raw || typeof raw !== 'object') continue
    const element = raw as {
      type?: unknown
      id?: unknown
      lat?: unknown
      lon?: unknown
    }
    if (element.type !== 'node') continue
    if (
      typeof element.id !== 'number' ||
      typeof element.lat !== 'number' ||
      typeof element.lon !== 'number' ||
      !Number.isFinite(element.lat) ||
      !Number.isFinite(element.lon) ||
      element.lat < -90 ||
      element.lat > 90 ||
      element.lon < -180 ||
      element.lon > 180
    ) {
      continue
    }

    const id = `node/${element.id}`
    if (seen.has(id)) continue
    seen.add(id)
    signals.push({ id, lng: element.lon, lat: element.lat })
  }

  return signals
}

/** Redondea el recuadro a una rejilla para no pedir Overpass en cada GPS. */
export function quantizeBBox(
  bbox: TrafficSignalBBox,
  step = QUANTIZE_STEP,
): TrafficSignalBBox {
  const [west, south, east, north] = bbox
  const cell = Math.max(0.001, step)
  const round = (value: number) => Number(value.toFixed(6))
  return [
    round(Math.floor(west / cell) * cell),
    round(Math.floor(south / cell) * cell),
    round(Math.ceil(east / cell) * cell),
    round(Math.ceil(north / cell) * cell),
  ]
}

export function trafficSignalBBoxKey(bbox: TrafficSignalBBox): string {
  return bbox.map((value) => value.toFixed(4)).join(',')
}

/**
 * Recuadro que cubre los primeros metros de ruta por delante del vehículo.
 * Así Overpass solo devuelve semáforos cercanos al corredor visible.
 */
export function trafficSignalBBoxForSegments(
  segments: CorridorSegmentInput[],
  maxDistanceMeters = 1_600,
  paddingMeters = 70,
): TrafficSignalBBox | null {
  let budget = Math.max(0, maxDistanceMeters)
  let minLng = Infinity
  let maxLng = -Infinity
  let minLat = Infinity
  let maxLat = -Infinity
  let found = false

  const addPoint = (lng: number, lat: number) => {
    found = true
    minLng = Math.min(minLng, lng)
    maxLng = Math.max(maxLng, lng)
    minLat = Math.min(minLat, lat)
    maxLat = Math.max(maxLat, lat)
  }

  for (const segment of segments) {
    if (budget <= 0) break
    const coordinates = segment.coordinates
    if (coordinates.length === 0) continue
    addPoint(coordinates[0][0], coordinates[0][1])

    for (let index = 1; index < coordinates.length; index += 1) {
      const a = coordinates[index - 1]
      const b = coordinates[index]
      const length = distanceMeters(
        { lng: a[0], lat: a[1] },
        { lng: b[0], lat: b[1] },
      )
      if (length <= 0) continue

      if (length <= budget) {
        addPoint(b[0], b[1])
        budget -= length
      } else {
        const t = budget / length
        addPoint(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
        budget = 0
        break
      }
    }
  }

  if (!found) return null

  const centerLat = (minLat + maxLat) / 2
  const latPad = paddingMeters / 111_195
  const lngPad =
    paddingMeters /
    (111_195 * Math.max(0.1, Math.cos((centerLat * Math.PI) / 180)))

  return [
    Math.max(-180, minLng - lngPad),
    Math.max(-85, minLat - latPad),
    Math.min(180, maxLng + lngPad),
    Math.min(85, maxLat + latPad),
  ]
}

/** Deja solo semáforos cercanos a la ruta, ordenados de atrás hacia adelante. */
export function filterSignalsNearSegments(
  signals: TrafficSignal[],
  segments: CorridorSegmentInput[],
  maxDistanceMeters = 45,
  limit = 16,
): TrafficSignal[] {
  if (signals.length === 0 || segments.length === 0 || limit <= 0) return []

  const matches: Array<{ signal: TrafficSignal; distance: number; order: number }> =
    []

  for (const signal of signals) {
    let best: { distance: number; order: number } | null = null
    let segmentStart = 0

    for (const segment of segments) {
      const coordinates = segment.coordinates
      let local = segmentStart
      for (let index = 0; index < coordinates.length - 1; index += 1) {
        const a: LatLng = { lng: coordinates[index][0], lat: coordinates[index][1] }
        const b: LatLng = {
          lng: coordinates[index + 1][0],
          lat: coordinates[index + 1][1],
        }
        const length = distanceMeters(a, b)
        const projection = projectOnSegment({ lng: signal.lng, lat: signal.lat }, a, b)
        if (!best || projection.distance < best.distance) {
          best = {
            distance: projection.distance,
            order: local + length * projection.t,
          }
        }
        local += length
      }
      segmentStart = local
    }

    if (best && best.distance <= maxDistanceMeters) {
      matches.push({ signal, distance: best.distance, order: best.order })
    }
  }

  return matches
    .sort((left, right) => left.order - right.order)
    .slice(0, limit)
    .map((match) => match.signal)
}

function isFresh(fetchedAt: number): boolean {
  return Date.now() - fetchedAt <= CACHE_TTL_MS
}

async function readCached(
  key: string,
): Promise<{ fetchedAt: number; signals: TrafficSignal[] } | null> {
  const memory = memoryCache.get(key)
  if (memory) return memory

  try {
    const stored = (await get<unknown>(key, store)) as
      | { fetchedAt?: unknown; signals?: unknown }
      | undefined
    if (
      stored &&
      typeof stored.fetchedAt === 'number' &&
      Array.isArray(stored.signals)
    ) {
      const signals = stored.signals.filter(
        (signal): signal is TrafficSignal =>
          Boolean(
            signal &&
              typeof signal === 'object' &&
              typeof (signal as TrafficSignal).id === 'string' &&
              typeof (signal as TrafficSignal).lat === 'number' &&
              typeof (signal as TrafficSignal).lng === 'number',
          ),
      )
      const entry = { fetchedAt: stored.fetchedAt, signals }
      memoryCache.set(key, entry)
      return entry
    }
  } catch {
    // IndexedDB puede fallar en modo privado; seguimos sin caché.
  }

  return null
}

/**
 * Pide los semáforos del corredor a Overpass con caché local de 24 horas.
 * Si no hay red, devuelve la última copia guardada (aunque esté vencida).
 */
export async function fetchTrafficSignals(
  bbox: TrafficSignalBBox,
  signal: AbortSignal,
): Promise<TrafficSignal[]> {
  const key = trafficSignalBBoxKey(bbox)
  const cached = await readCached(key)
  if (cached && isFresh(cached.fetchedAt)) return cached.signals
  if (signal.aborted) return cached?.signals ?? []

  const query = buildTrafficSignalQuery(bbox)

  for (const endpoint of SIGNAL_ENDPOINTS) {
    try {
      const requestSignal =
        typeof AbortSignal.timeout === 'function' &&
        typeof AbortSignal.any === 'function'
          ? AbortSignal.any([signal, AbortSignal.timeout(8_000)])
          : signal
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({ data: query }),
        signal: requestSignal,
      })
      if (!response.ok) continue

      const json: unknown = await response.json()
      const signals = parseTrafficSignalsResponse(json)
      // No guardamos respuestas vacías: pueden ser un fallo temporal de la
      // instancia y dejarían la zona sin semáforos durante 24 horas.
      if (signals.length > 0) {
        const entry = { fetchedAt: Date.now(), signals }
        memoryCache.set(key, entry)
        try {
          await set(key, entry, store)
        } catch {
          // Sin IndexedDB la caché en memoria de la sesión sigue sirviendo.
        }
      }
      return signals
    } catch {
      if (signal.aborted) return cached?.signals ?? []
      // Probamos la siguiente instancia pública de Overpass.
    }
  }

  return cached?.signals ?? []
}
