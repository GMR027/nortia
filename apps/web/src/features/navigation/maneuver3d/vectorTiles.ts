import { VectorTile, type VectorTileFeature } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'
import type { ManeuverSceneGeometry } from '../maneuverMap'
import type {
  LngLatBounds,
  LngLatTuple,
  ManeuverVectorData,
  RoadClass,
  VectorArea,
  VectorBuilding,
  VectorRoad,
  VectorWaterway,
} from './types'

export const VECTOR_TILE_ZOOM = 14
export const ONLINE_TILEJSON_URL = 'https://tiles.openfreemap.org/planet'

export type TileFetcher = (
  url: string,
  signal?: AbortSignal,
) => Promise<ArrayBuffer>

const ROAD_CLASSES: Record<string, RoadClass> = {
  motorway: 'motorway',
  trunk: 'trunk',
  primary: 'primary',
  secondary: 'secondary',
  tertiary: 'tertiary',
  minor: 'minor',
  service: 'service',
  track: 'track',
  path: 'path',
  rail: 'rail',
}

const RAIL_SUBCLASSES = new Set([
  'rail',
  'narrow_gauge',
  'preserved',
  'funicular',
  'subway',
  'light_rail',
  'monorail',
  'tram',
])

let tileTemplatePromise: Promise<string> | null = null

async function defaultFetcher(
  url: string,
  signal?: AbortSignal,
): Promise<ArrayBuffer> {
  const response = await fetch(url, { signal })
  if (!response.ok) {
    throw new Error(`No se pudo descargar la tesela ${url} (${response.status})`)
  }
  return response.arrayBuffer()
}

export function lonToTile(lon: number, zoom: number): number {
  return Math.floor(((lon + 180) / 360) * 2 ** zoom)
}

export function latToTile(lat: number, zoom: number): number {
  const safe = Math.max(-85.0511, Math.min(85.0511, lat))
  const radians = (safe * Math.PI) / 180
  return Math.floor(
    ((1 - Math.log(Math.tan(radians) + 1 / Math.cos(radians)) / Math.PI) / 2) *
      2 ** zoom,
  )
}

export function tileLng(tileX: number, zoom: number): number {
  return (tileX / 2 ** zoom) * 360 - 180
}

export function tileLat(tileY: number, zoom: number): number {
  const n = Math.PI - (2 * Math.PI * tileY) / 2 ** zoom
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)))
}

export function routeBoundsMeters(
  geometry: ManeuverSceneGeometry,
  marginMeters: number,
): LngLatBounds {
  const first = geometry.route[0]
  const lat0 = first?.lat ?? 0
  const metersPerLng = 111_195 * Math.max(0.1, Math.cos((lat0 * Math.PI) / 180))
  let minLng = Number.POSITIVE_INFINITY
  let maxLng = Number.NEGATIVE_INFINITY
  let minLat = Number.POSITIVE_INFINITY
  let maxLat = Number.NEGATIVE_INFINITY
  for (const point of geometry.route) {
    minLng = Math.min(minLng, point.lng)
    maxLng = Math.max(maxLng, point.lng)
    minLat = Math.min(minLat, point.lat)
    maxLat = Math.max(maxLat, point.lat)
  }
  if (!Number.isFinite(minLng)) {
    return { minLng: 0, maxLng: 0, minLat: 0, maxLat: 0 }
  }
  const dLng = marginMeters / metersPerLng
  const dLat = marginMeters / 111_195
  return {
    minLng: minLng - dLng,
    maxLng: maxLng + dLng,
    minLat: minLat - dLat,
    maxLat: maxLat + dLat,
  }
}

function pointsBounds(points: LngLatTuple[]): LngLatBounds {
  let minLng = Number.POSITIVE_INFINITY
  let maxLng = Number.NEGATIVE_INFINITY
  let minLat = Number.POSITIVE_INFINITY
  let maxLat = Number.NEGATIVE_INFINITY
  for (const [lng, lat] of points) {
    minLng = Math.min(minLng, lng)
    maxLng = Math.max(maxLng, lng)
    minLat = Math.min(minLat, lat)
    maxLat = Math.max(maxLat, lat)
  }
  return { minLng, maxLng, minLat, maxLat }
}

function boundsOverlap(a: LngLatBounds, b: LngLatBounds): boolean {
  return !(
    a.maxLng < b.minLng ||
    a.minLng > b.maxLng ||
    a.maxLat < b.minLat ||
    a.minLat > b.maxLat
  )
}

function asLines(geometry: unknown): LngLatTuple[][] {
  if (!geometry || typeof geometry !== 'object') return []
  const geo = geometry as {
    type?: string
    coordinates?: unknown
  }
  if (geo.type === 'LineString') {
    return [geo.coordinates as LngLatTuple[]]
  }
  if (geo.type === 'MultiLineString') {
    return geo.coordinates as LngLatTuple[][]
  }
  return []
}

function asPolygons(geometry: unknown): LngLatTuple[][][] {
  if (!geometry || typeof geometry !== 'object') return []
  const geo = geometry as { type?: string; coordinates?: unknown }
  if (geo.type === 'Polygon') {
    return [geo.coordinates as LngLatTuple[][]]
  }
  if (geo.type === 'MultiPolygon') {
    return geo.coordinates as LngLatTuple[][][]
  }
  return []
}

function parseFeatureGeometry(feature: VectorTileFeature, x: number, y: number, z: number) {
  return feature.toGeoJSON(x, y, z).geometry
}

function normalizeColour(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed) return null
  // Evita valores no-cromáticos raros de OSM; el renderer valida el color.
  if (trimmed.length > 32) return null
  return trimmed
}

export function decodeManeuverTile(
  buffer: ArrayBuffer | Uint8Array,
  x: number,
  y: number,
  z: number,
  bounds: LngLatBounds,
): ManeuverVectorData {
  const tile = new VectorTile(new PbfReader(new Uint8Array(buffer)))
  const roads: VectorRoad[] = []
  const buildings: VectorBuilding[] = []
  const areas: VectorArea[] = []
  const waterways: VectorWaterway[] = []

  const transportation = tile.layers.transportation
  if (transportation) {
    for (let index = 0; index < transportation.length; index += 1) {
      const feature = transportation.feature(index)
      const props = feature.properties
      const rawClass = String(props.class ?? '')
      const subclass =
        typeof props.subclass === 'string' ? props.subclass : null
      let roadClass: RoadClass | undefined = ROAD_CLASSES[rawClass]
      if (!roadClass && subclass && RAIL_SUBCLASSES.has(subclass)) {
        roadClass = 'rail'
      }
      if (!roadClass) continue
      if (roadClass === 'rail' && subclass && !RAIL_SUBCLASSES.has(subclass)) {
        // Un camino con subclass railway no esperada se descarta.
        if (rawClass === 'rail') roadClass = 'rail'
      }
      const geometry = parseFeatureGeometry(feature, x, y, z)
      for (const line of asLines(geometry)) {
        if (line.length < 2) continue
        if (!boundsOverlap(pointsBounds(line), bounds)) continue
        roads.push({
          roadClass,
          points: line,
          brunnel: typeof props.brunnel === 'string' ? props.brunnel : null,
          layer: typeof props.layer === 'number' ? props.layer : 0,
          ramp: Boolean(props.ramp),
          subclass,
          surface: typeof props.surface === 'string' ? props.surface : null,
          oneway:
            typeof props.oneway === 'number'
              ? props.oneway
              : props.oneway === true
                ? 1
                : 0,
        })
      }
    }
  }

  const building = tile.layers.building
  if (building) {
    for (let index = 0; index < building.length; index += 1) {
      const feature = building.feature(index)
      const props = feature.properties
      if (props.hide_3d === true) continue
      const geometry = parseFeatureGeometry(feature, x, y, z)
      for (const polygon of asPolygons(geometry)) {
        const outer = polygon[0]
        if (!outer || outer.length < 4) continue
        if (!boundsOverlap(pointsBounds(outer), bounds)) continue
        buildings.push({
          rings: polygon,
          height:
            typeof props.render_height === 'number' ? props.render_height : 4,
          minHeight:
            typeof props.render_min_height === 'number'
              ? props.render_min_height
              : 0,
          colour: normalizeColour(props.colour),
        })
      }
    }
  }

  const pushArea = (
    feature: VectorTileFeature,
    kind: VectorArea['kind'],
    detail?: string | null,
    subclass?: string | null,
  ) => {
    const geometry = parseFeatureGeometry(feature, x, y, z)
    for (const polygon of asPolygons(geometry)) {
      const outer = polygon[0]
      if (!outer || outer.length < 4) continue
      if (!boundsOverlap(pointsBounds(outer), bounds)) continue
      areas.push({
        kind,
        rings: polygon,
        detail: detail ?? null,
        subclass: subclass ?? null,
      })
    }
  }

  const park = tile.layers.park
  if (park) {
    for (let index = 0; index < park.length; index += 1) {
      const feature = park.feature(index)
      pushArea(
        feature,
        'park',
        typeof feature.properties.class === 'string'
          ? feature.properties.class
          : null,
      )
    }
  }
  const landuse = tile.layers.landuse
  if (landuse) {
    for (let index = 0; index < landuse.length; index += 1) {
      const feature = landuse.feature(index)
      pushArea(
        feature,
        'landuse',
        typeof feature.properties.class === 'string'
          ? feature.properties.class
          : null,
      )
    }
  }
  const landcover = tile.layers.landcover
  if (landcover) {
    for (let index = 0; index < landcover.length; index += 1) {
      const feature = landcover.feature(index)
      pushArea(
        feature,
        'landcover',
        typeof feature.properties.class === 'string'
          ? feature.properties.class
          : null,
        typeof feature.properties.subclass === 'string'
          ? feature.properties.subclass
          : null,
      )
    }
  }
  const water = tile.layers.water
  if (water) {
    for (let index = 0; index < water.length; index += 1) {
      const feature = water.feature(index)
      pushArea(
        feature,
        'water',
        typeof feature.properties.class === 'string'
          ? feature.properties.class
          : null,
      )
    }
  }

  const waterway = tile.layers.waterway
  if (waterway) {
    for (let index = 0; index < waterway.length; index += 1) {
      const feature = waterway.feature(index)
      const props = feature.properties
      const geometry = parseFeatureGeometry(feature, x, y, z)
      for (const line of asLines(geometry)) {
        if (line.length < 2) continue
        if (!boundsOverlap(pointsBounds(line), bounds)) continue
        waterways.push({
          points: line,
          waterClass:
            typeof props.class === 'string' ? props.class : null,
          brunnel:
            typeof props.brunnel === 'string' ? props.brunnel : null,
          intermittent: Boolean(props.intermittent),
        })
      }
    }
  }

  return {
    roads,
    buildings,
    areas,
    waterways,
    tilesLoaded: 1,
    source: 'tiles',
  }
}

export async function resolveTileTemplate(
  signal?: AbortSignal,
): Promise<string> {
  if (tileTemplatePromise) return tileTemplatePromise
  tileTemplatePromise = (async () => {
    const response = await fetch(ONLINE_TILEJSON_URL, { signal })
    if (!response.ok) throw new Error('No se pudo leer TileJSON de OpenFreeMap')
    const json = (await response.json()) as { tiles?: string[] }
    const template = json.tiles?.[0]
    if (!template) throw new Error('TileJSON sin plantilla de teselas')
    return template
  })()
  try {
    return await tileTemplatePromise
  } catch (error) {
    tileTemplatePromise = null
    throw error
  }
}

export function clearTileTemplateCache(): void {
  tileTemplatePromise = null
}

export async function fetchManeuverVectors(
  geometry: ManeuverSceneGeometry,
  options: {
    marginMeters?: number
    tileTemplate?: string
    fetcher?: TileFetcher
    signal?: AbortSignal
    zoom?: number
  } = {},
): Promise<ManeuverVectorData> {
  const fetcher = options.fetcher ?? defaultFetcher
  const zoom = options.zoom ?? VECTOR_TILE_ZOOM
  const template =
    options.tileTemplate ?? (await resolveTileTemplate(options.signal))
  const bounds = routeBoundsMeters(
    geometry,
    options.marginMeters ?? 130,
  )
  const minX = Math.max(0, Math.min(2 ** zoom - 1, lonToTile(bounds.minLng, zoom)))
  const maxX = Math.max(0, Math.min(2 ** zoom - 1, lonToTile(bounds.maxLng, zoom)))
  const minY = Math.max(0, Math.min(2 ** zoom - 1, latToTile(bounds.maxLat, zoom)))
  const maxY = Math.max(0, Math.min(2 ** zoom - 1, latToTile(bounds.minLat, zoom)))

  const tasks: Array<Promise<ManeuverVectorData>> = []
  for (let x = minX; x <= maxX; x += 1) {
    for (let y = minY; y <= maxY; y += 1) {
      const url = template
        .replace('{z}', String(zoom))
        .replace('{x}', String(x))
        .replace('{y}', String(y))
      tasks.push(
        fetcher(url, options.signal).then((buffer) =>
          decodeManeuverTile(buffer, x, y, zoom, bounds),
        ),
      )
    }
  }

  const results = await Promise.allSettled(tasks)
  const merged: ManeuverVectorData = {
    roads: [],
    buildings: [],
    areas: [],
    waterways: [],
    tilesLoaded: 0,
    source: 'tiles',
  }
  let error: unknown = null
  for (const result of results) {
    if (result.status === 'rejected') {
      error = result.reason
      continue
    }
    if (result.value) {
      merged.roads.push(...result.value.roads)
      merged.buildings.push(...result.value.buildings)
      merged.areas.push(...result.value.areas)
      merged.waterways!.push(...(result.value.waterways ?? []))
      merged.tilesLoaded = (merged.tilesLoaded ?? 0) + 1
    }
  }
  if (merged.tilesLoaded === 0) {
    throw error instanceof Error ? error : new Error('Sin teselas vectoriales')
  }
  return merged
}
