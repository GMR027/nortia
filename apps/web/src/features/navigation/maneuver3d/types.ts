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

/** [longitud, latitud] */
export type LngLatTuple = [number, number]

export type VectorRoad = {
  roadClass: RoadClass
  points: LngLatTuple[]
  brunnel: string | null
  layer: number
  ramp: boolean
}

export type VectorBuilding = {
  /** Anillo exterior seguido de huecos, en [lng, lat]. */
  rings: LngLatTuple[][]
  height: number
  minHeight: number
}

export type VectorArea = {
  kind: 'park' | 'water' | 'landuse'
  rings: LngLatTuple[][]
}

export type ManeuverVectorData = {
  roads: VectorRoad[]
  buildings: VectorBuilding[]
  areas: VectorArea[]
  tilesLoaded?: number
  source?: 'tiles' | 'fixture'
}

export type SceneOptions = {
  /** Metros de aproximación visibles antes de la acción. */
  approachWindowM?: number
  /** Metros visibles después de la acción. */
  exitWindowM?: number
  /** Margen de vialidad de contexto alrededor de la ruta en metros. */
  contextMeters?: number
  routeHalfWidthM?: number
  tiltDeg?: number
  includeBuildings?: boolean
  includeAreas?: boolean
  includeSurroundingRoads?: boolean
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
  routePoints: number
  triangles: number
  prepareMs: number
}

export type RenderResult = {
  dataUrl: string
  width: number
  height: number
  stats: SceneStats & { renderMs: number }
}

export type Scenario = {
  id: string
  title: string
  subtitle: string
  geometry: ManeuverSceneGeometry
  vectors: ManeuverVectorData | null
  source: 'tiles' | 'fixture'
  options?: SceneOptions
}
