import type { ManeuverSceneGeometry } from '../maneuverMap'

export type LocalPoint = {
  x: number
  y: number
}

export type Bounds2D = {
  minX: number
  maxX: number
  minY: number
  maxY: number
}

export type RoadClass =
  | 'motorway'
  | 'trunk'
  | 'primary'
  | 'secondary'
  | 'tertiary'
  | 'minor'
  | 'service'
  | 'track'
  | 'path'
  | 'rail'

/** [longitud, latitud] */
export type LngLatTuple = [number, number]

export type VectorRoad = {
  roadClass: RoadClass
  points: LngLatTuple[]
  brunnel: string | null
  layer: number
  ramp: boolean
  /** Subtipo OSM (rail, footway, pedestrian, cycleway, etc.). */
  subclass?: string | null
  surface?: string | null
  oneway?: number
}

export type VectorBuilding = {
  /** Anillo exterior seguido de huecos, en [lng, lat]. */
  rings: LngLatTuple[][]
  height: number
  minHeight: number
  /** Color OSM (building:colour) si la fuente lo incluye. */
  colour?: string | null
}

export type VectorArea = {
  kind: 'park' | 'water' | 'landuse' | 'landcover'
  rings: LngLatTuple[][]
  /** Clase principal (grass, wood, residential, pitch, lake...). */
  detail?: string | null
  /** Subclase original (park, forest, scrub, meadow...). */
  subclass?: string | null
}

export type VectorWaterway = {
  points: LngLatTuple[]
  waterClass: string | null
  brunnel: string | null
  intermittent: boolean
}

export type ManeuverVectorData = {
  roads: VectorRoad[]
  buildings: VectorBuilding[]
  areas: VectorArea[]
  waterways?: VectorWaterway[]
  tilesLoaded?: number
  source?: 'tiles' | 'fixture'
}

/** Bounding box geográfica de una fuente de elevación. */
export type LngLatBounds = {
  minLng: number
  maxLng: number
  minLat: number
  maxLat: number
}

/**
 * Malla regular de elevaciones (metros sobre el nivel del mar).
 * La fila 0 corresponde a maxLat y la columna 0 a minLng.
 */
export type TerrainData = {
  bounds: LngLatBounds
  width: number
  height: number
  elevations: Float32Array
  zoom: number
  source: 'terrarium' | 'synthetic' | 'flat'
  tilesLoaded?: number
}

export type ManeuverTheme = 'infra' | 'diorama'
export type CameraMode = 'auto' | 'ortho' | 'perspective'

export type SceneOptions = {
  /** Metros de aproximación visibles antes de la acción. */
  approachWindowM?: number
  /** Metros visibles después de la acción. */
  exitWindowM?: number
  /** Margen de vialidad de contexto alrededor de la ruta en metros. */
  contextMeters?: number
  routeHalfWidthM?: number
  tiltDeg?: number
  /** Tema visual: 'infra' (día realista) o 'diorama' (azul oscuro). */
  theme?: ManeuverTheme
  /** Tipo de cámara; 'auto' usa perspectiva en puentes y orto en el resto. */
  camera?: CameraMode
  fovDeg?: number
  includeBuildings?: boolean
  includeAreas?: boolean
  includeSurroundingRoads?: boolean
  includeVegetation?: boolean
  includeStreetFurniture?: boolean
  includeVehicles?: boolean
  /** Para muestras sintéticas: puntos extra de encuadre en coordenadas locales. */
  framePointsLocal?: LocalPoint[]
  /** Escala visual de la altura de edificios reales. */
  buildingHeightScale?: number
}

export type RenderOptions = SceneOptions & {
  width: number
  height: number
  pixelRatio?: number
  background?: string
}

export type SceneStats = {
  roads: number
  buildings: number
  areas: number
  waterways: number
  routePoints: number
  trees: number
  terrainSource: string
  terrainTiles: number
  triangles: number
  prepareMs: number
}

export type ManeuverRouteProjection = {
  /** Distancia absoluta sobre la ruta completa. */
  distance: number
  /** Coordenada normalizada 0..1 respecto al ancho de la lámina. */
  u: number
  /** Coordenada normalizada 0..1 respecto al alto de la lámina. */
  v: number
}

export type RenderResult = {
  dataUrl: string
  width: number
  height: number
  /** Trazado de la ruta visible proyectado a la cámara 3D. */
  routePath: ManeuverRouteProjection[]
  stats: SceneStats & { renderMs: number }
}

export type Scenario = {
  id: string
  title: string
  subtitle: string
  geometry: ManeuverSceneGeometry
  vectors: ManeuverVectorData | null
  /** Terreno sintético o real precargado; si falta se descarga del DEM. */
  terrain?: TerrainData | null
  source: 'tiles' | 'fixture'
  options?: SceneOptions
}
