import { createStore, get, set } from 'idb-keyval'
import type { BBox, POI } from './types'

export type PoiCacheEntry = {
  key: string
  bbox: BBox
  categoryKey: string
  limit: number
  fetchedAt: number
  pois: POI[]
}

const CACHE_KEY = 'entries'
const CACHE_TTL_MS = 24 * 60 * 60 * 1000
const MAX_ENTRIES = 24
const store = createStore('nortia-poi-cache', 'v1')

let entries: PoiCacheEntry[] = []
let loaded = false
let loading: Promise<void> | null = null
let writeQueue: Promise<void> = Promise.resolve()

function isEntry(value: unknown): value is PoiCacheEntry {
  if (!value || typeof value !== 'object') return false
  const entry = value as Partial<PoiCacheEntry>
  return (
    typeof entry.key === 'string' &&
    Array.isArray(entry.bbox) &&
    entry.bbox.length === 4 &&
    entry.bbox.every((value) => typeof value === 'number') &&
    typeof entry.categoryKey === 'string' &&
    typeof entry.limit === 'number' &&
    typeof entry.fetchedAt === 'number' &&
    Array.isArray(entry.pois)
  )
}

function persist(): void {
  const snapshot = entries
  writeQueue = writeQueue
    .then(() => set(CACHE_KEY, snapshot, store))
    .catch(() => {
      // IndexedDB puede fallar en modo privado; la caché en memoria sigue.
    })
}

export async function loadPoiCache(): Promise<void> {
  if (loaded) return
  if (loading) return loading

  loading = (async () => {
    try {
      const raw = await get<unknown>(CACHE_KEY, store)
      if (Array.isArray(raw)) {
        entries = raw.filter(isEntry).sort((a, b) => b.fetchedAt - a.fetchedAt)
      }
    } catch {
      entries = []
    } finally {
      loaded = true
    }
  })()

  await loading
}

export function isPoiCacheLoaded(): boolean {
  return loaded
}

export function getPoiCacheEntries(): PoiCacheEntry[] {
  return entries
}

export function bboxKey(bbox: BBox): string {
  return bbox.map((value) => value.toFixed(4)).join(',')
}

export function padBBox(bbox: BBox, factor = 0.5): BBox {
  const [west, south, east, north] = bbox
  const width = Math.max(0.0001, east - west)
  const height = Math.max(0.0001, north - south)
  const latPadding = height * factor
  const lngPadding = width * factor

  return [
    Math.max(-180, west - lngPadding),
    Math.max(-85, south - latPadding),
    Math.min(180, east + lngPadding),
    Math.min(85, north + latPadding),
  ]
}

export function containsBBox(outer: BBox, inner: BBox): boolean {
  return (
    outer[0] <= inner[0] &&
    outer[1] <= inner[1] &&
    outer[2] >= inner[2] &&
    outer[3] >= inner[3]
  )
}

export function intersectsBBox(left: BBox, right: BBox): boolean {
  return !(
    left[2] < right[0] ||
    left[0] > right[2] ||
    left[3] < right[1] ||
    left[1] > right[3]
  )
}

export function pointInBBox(poi: POI, bbox: BBox): boolean {
  return (
    poi.longitude >= bbox[0] &&
    poi.longitude <= bbox[2] &&
    poi.latitude >= bbox[1] &&
    poi.latitude <= bbox[3]
  )
}

export function shiftBBox(
  bbox: BBox,
  direction: 'north' | 'south' | 'east' | 'west',
  factor = 0.6,
): BBox {
  const [west, south, east, north] = bbox
  const width = east - west
  const height = north - south
  const clamp = (next: BBox): BBox => [
    Math.max(-180, next[0]),
    Math.max(-85, next[1]),
    Math.min(180, next[2]),
    Math.min(85, next[3]),
  ]

  if (direction === 'east') {
    return clamp([
      west + width * factor,
      south,
      east + width * factor,
      north,
    ])
  }
  if (direction === 'west') {
    return clamp([
      west - width * factor,
      south,
      east - width * factor,
      north,
    ])
  }
  if (direction === 'north') {
    return clamp([
      west,
      south + height * factor,
      east,
      north + height * factor,
    ])
  }
  return clamp([
    west,
    south - height * factor,
    east,
    north - height * factor,
  ])
}

export function cachedPoisForBounds(
  bbox: BBox,
  categoryKey: string,
  limit: number,
): POI[] {
  const seen = new Set<string>()
  const result: POI[] = []

  for (const entry of entries) {
    if (entry.categoryKey !== categoryKey) continue
    if (entry.limit !== limit) continue
    if (!intersectsBBox(entry.bbox, bbox)) continue

    for (const poi of entry.pois) {
      if (seen.has(poi.id) || !pointInBBox(poi, bbox)) continue
      seen.add(poi.id)
      result.push(poi)
      if (result.length >= limit) return result
    }
  }

  return result
}

export function hasFreshCoverage(
  bbox: BBox,
  categoryKey: string,
  limit: number,
  now = Date.now(),
): boolean {
  return entries.some(
    (entry) =>
      entry.categoryKey === categoryKey &&
      entry.limit === limit &&
      now - entry.fetchedAt <= CACHE_TTL_MS &&
      containsBBox(entry.bbox, bbox),
  )
}

export function cachedEntry(
  bbox: BBox,
  categoryKey: string,
  limit: number,
): PoiCacheEntry | null {
  return (
    entries.find(
      (entry) =>
        entry.categoryKey === categoryKey &&
        entry.limit === limit &&
        bboxKey(entry.bbox) === bboxKey(bbox),
    ) ?? null
  )
}

export async function savePoiCacheEntry(input: {
  bbox: BBox
  categoryKey: string
  limit: number
  pois: POI[]
}): Promise<PoiCacheEntry> {
  await loadPoiCache()

  const entry: PoiCacheEntry = {
    key: `${bboxKey(input.bbox)}|${input.categoryKey}|${input.limit}`,
    bbox: input.bbox,
    categoryKey: input.categoryKey,
    limit: input.limit,
    fetchedAt: Date.now(),
    pois: input.pois,
  }

  entries = [
    entry,
    ...entries.filter((item) => item.key !== entry.key),
  ]
    .sort((a, b) => b.fetchedAt - a.fetchedAt)
    .slice(0, MAX_ENTRIES)
  persist()
  return entry
}

export async function clearPoiCache(): Promise<void> {
  entries = []
  loaded = true
  persist()
}

export const POI_CACHE_TTL_MS = CACHE_TTL_MS
