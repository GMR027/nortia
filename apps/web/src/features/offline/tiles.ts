import {
  AVERAGE_DEM_BYTES,
  AVERAGE_SATELLITE_BYTES,
  AVERAGE_VECTOR_BYTES,
  DEM_MAX_ZOOM,
  GLYPH_RESERVED_BYTES,
  SATELLITE_MAX_ZOOM,
  VECTOR_MAX_ZOOM,
} from './constants'
import type { OfflineRegionRow } from './types'

export type Bounds = {
  minLng: number
  minLat: number
  maxLng: number
  maxLat: number
}

export type ZoomRange = {
  minZoom: number
  maxZoom: number
}

export type TileCoord = {
  z: number
  x: number
  y: number
}

export type TileRange = {
  minX: number
  maxX: number
  minY: number
  maxY: number
}

const MAX_MERCATOR_LAT = 85.05112878

export function lonToTile(lon: number, zoom: number): number {
  return Math.floor(((lon + 180) / 360) * 2 ** zoom)
}

export function latToTile(lat: number, zoom: number): number {
  const safeLat = Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, lat))
  const radians = (safeLat * Math.PI) / 180
  const tile = Math.floor(
    ((1 -
      Math.log(Math.tan(radians) + 1 / Math.cos(radians)) / Math.PI) /
      2) *
      2 ** zoom,
  )

  return Math.max(0, Math.min(2 ** zoom - 1, tile))
}

export function tileRangeForBounds(bounds: Bounds, zoom: number): TileRange {
  const limit = 2 ** zoom - 1
  const minX = Math.max(0, Math.min(limit, lonToTile(bounds.minLng, zoom)))
  const maxX = Math.max(0, Math.min(limit, lonToTile(bounds.maxLng, zoom)))
  const minY = Math.max(0, Math.min(limit, latToTile(bounds.maxLat, zoom)))
  const maxY = Math.max(0, Math.min(limit, latToTile(bounds.minLat, zoom)))

  return {
    minX: Math.min(minX, maxX),
    maxX: Math.max(minX, maxX),
    minY: Math.min(minY, maxY),
    maxY: Math.max(minY, maxY),
  }
}

export function countTilesForBounds(
  bounds: Bounds,
  minZoom: number,
  maxZoom: number,
  cap = 22,
): number {
  let total = 0
  const safeMin = Math.max(0, Math.min(cap, minZoom))
  const safeMax = Math.max(safeMin, Math.min(cap, maxZoom))

  for (let zoom = safeMin; zoom <= safeMax; zoom += 1) {
    const range = tileRangeForBounds(bounds, zoom)
    total +=
      (range.maxX - range.minX + 1) * (range.maxY - range.minY + 1)
  }

  return total
}

export function tileCoordsForBounds(
  bounds: Bounds,
  minZoom: number,
  maxZoom: number,
  cap = 22,
): TileCoord[] {
  const coords: TileCoord[] = []
  const safeMin = Math.max(0, Math.min(cap, minZoom))
  const safeMax = Math.max(safeMin, Math.min(cap, maxZoom))

  for (let zoom = safeMin; zoom <= safeMax; zoom += 1) {
    const range = tileRangeForBounds(bounds, zoom)
    for (let x = range.minX; x <= range.maxX; x += 1) {
      for (let y = range.minY; y <= range.maxY; y += 1) {
        coords.push({ z: zoom, x, y })
      }
    }
  }

  return coords
}

export function regionBounds(region: {
  min_lng: number
  min_lat: number
  max_lng: number
  max_lat: number
}): Bounds {
  return {
    minLng: region.min_lng,
    minLat: region.min_lat,
    maxLng: region.max_lng,
    maxLat: region.max_lat,
  }
}

/**
 * Estimación deliberadamente conservadora. Se usa para avisar antes de
 * descargar y para bloquear si no cabe en la cuota; los bytes reales se
 * cuentan durante la descarga.
 */
export function estimateRegionBytes(
  region: Pick<
    OfflineRegionRow,
    'min_lng' | 'min_lat' | 'max_lng' | 'max_lat' | 'min_zoom' | 'max_zoom'
  >,
): number {
  const bounds = regionBounds(region)
  const vectorTiles = countTilesForBounds(
    bounds,
    region.min_zoom,
    Math.min(region.max_zoom, VECTOR_MAX_ZOOM),
  )
  const satelliteTiles = countTilesForBounds(
    bounds,
    region.min_zoom,
    Math.min(region.max_zoom, SATELLITE_MAX_ZOOM),
  )
  const demTiles = countTilesForBounds(
    bounds,
    region.min_zoom,
    Math.min(region.max_zoom, DEM_MAX_ZOOM),
  )

  return Math.max(
    1,
    Math.round(
      vectorTiles * AVERAGE_VECTOR_BYTES +
        satelliteTiles * AVERAGE_SATELLITE_BYTES +
        demTiles * AVERAGE_DEM_BYTES +
        GLYPH_RESERVED_BYTES,
    ),
  )
}

export function boundsContainPoint(
  bounds: Bounds,
  longitude: number,
  latitude: number,
): boolean {
  return (
    longitude >= bounds.minLng &&
    longitude <= bounds.maxLng &&
    latitude >= bounds.minLat &&
    latitude <= bounds.maxLat
  )
}

export function regionContainsPoint(
  region: Pick<
    OfflineRegionRow,
    'min_lng' | 'min_lat' | 'max_lng' | 'max_lat' | 'min_zoom' | 'max_zoom'
  >,
  longitude: number,
  latitude: number,
  zoom?: number,
): boolean {
  if (!boundsContainPoint(regionBounds(region), longitude, latitude)) {
    return false
  }

  if (zoom === undefined) return true
  return zoom >= region.min_zoom && zoom <= region.max_zoom
}

export function tileUrl(
  template: string,
  z: number,
  x: number,
  y: number,
): string {
  return template
    .replaceAll('{z}', String(z))
    .replaceAll('{x}', String(x))
    .replaceAll('{y}', String(y))
    .replaceAll('{ratio}', '')
    .replaceAll('{s}', 'a')
}

export function layerMaxZoom(
  kind: 'vector' | 'satellite' | 'dem',
  regionMaxZoom: number,
): number {
  const cap =
    kind === 'vector'
      ? VECTOR_MAX_ZOOM
      : kind === 'satellite'
        ? SATELLITE_MAX_ZOOM
        : DEM_MAX_ZOOM
  return Math.min(regionMaxZoom, cap)
}

export function cacheNameForRegion(
  userId: string,
  regionId: string,
  version: string,
): string {
  const safeVersion = version.replace(/[^a-zA-Z0-9._-]/g, '_')
  return `nortia-offline-${userId}-${regionId}-${safeVersion}`
}
