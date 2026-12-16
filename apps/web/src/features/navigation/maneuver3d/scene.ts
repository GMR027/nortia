import type { ManeuverSceneGeometry } from '../maneuverMap'
import { clamp } from '../geo'
import {
  boundsOfPoints,
  boundsOverlap,
  clipPolylineToBounds,
  densifyPolyline,
  expandBounds,
  isClosedPolyline,
  pointInRings,
  polygonArea,
  removeDuplicatePoints,
  smoothPolyline,
} from './geometry'
import {
  createRouteUpProjection,
  routePointAtDistance,
  sliceRouteWindow,
} from './projection'
import { sampleTerrainElevation, softenTerrainPeaks } from './terrain'
import type {
  Bounds2D,
  CameraMode,
  LocalPoint,
  ManeuverTheme,
  ManeuverVectorData,
  RoadClass,
  SceneOptions,
  SceneStats,
  TerrainData,
  VectorArea,
} from './types'

export const ROAD_TOP_OFFSET = 0.26
export const ROAD_THICKNESS = 0.36
export const ROUTE_TOP_OFFSET = 0.52
export const ROUTE_THICKNESS = 0.4
export const ROAD_MARKING_OFFSET = 0.035

export const ROAD_HALF_WIDTHS: Record<RoadClass, number> = {
  motorway: 9.2,
  trunk: 8.4,
  primary: 7.4,
  secondary: 6.2,
  tertiary: 5.0,
  minor: 3.7,
  service: 2.8,
  track: 2.1,
  path: 1.4,
  rail: 2.4,
}

export type PreparedRoad = {
  points: LocalPoint[]
  halfWidth: number
  roadClass: RoadClass
  brunnel: string | null
  layer: number
  ramp: boolean
  closed: boolean
  seed: number
  subclass: string | null
  surface: string | null
  oneway: number
}

export type PreparedBuilding = {
  rings: LocalPoint[][]
  height: number
  minHeight: number
  seed: number
  colour: string | null
}

export type PreparedArea = {
  rings: LocalPoint[][]
  kind: VectorArea['kind']
  detail: string | null
  subclass: string | null
  waterLevel?: number
}

export type PreparedWaterway = {
  points: LocalPoint[]
  waterClass: string | null
  intermittent: boolean
}

export type PreparedRoute = {
  /** Ruta suavizada con extensión para salir del cuadro por abajo. */
  ribbon: LocalPoint[]
  /** Ruta visible usada para encuadrar. */
  core: LocalPoint[]
  arrow: LocalPoint[]
  arrowTip: LocalPoint
  /** Distancia absoluta sobre la ruta completa al inicio de la ventana. */
  startDistance: number
  /** Distancia absoluta sobre la ruta completa al final de la ventana. */
  endDistance: number
}

/**
 * Campo de altura local (metros relativos a la elevación base de la acción).
 * Se muestrea con interpolación bilineal para vialidad, edificios y terreno.
 */
export type LocalTerrainField = {
  bounds: Bounds2D
  cols: number
  rows: number
  heights: Float32Array
  stepX: number
  stepY: number
  minHeight: number
  maxHeight: number
  baseElevation: number
  source: TerrainData['source'] | 'flat'
  tilesLoaded: number
}

export type ResolvedSceneOptions = {
  approachWindowM: number
  exitWindowM: number
  contextMeters: number
  routeHalfWidthM: number
  includeBuildings: boolean
  includeAreas: boolean
  includeSurroundingRoads: boolean
  includeVegetation: boolean
  includeStreetFurniture: boolean
  includeVehicles: boolean
  buildingHeightScale: number
  theme: ManeuverTheme
  camera: CameraMode
  fovDeg: number
  tiltDeg?: number
}

export type PreparedManeuverScene = {
  kind: ManeuverSceneGeometry['kind']
  route: PreparedRoute
  roads: PreparedRoad[]
  buildings: PreparedBuilding[]
  areas: PreparedArea[]
  waterways: PreparedWaterway[]
  terrain: LocalTerrainField
  focus: LocalPoint
  framePoints: LocalPoint[]
  clipBounds: Bounds2D
  frameHalfExtent: number
  options: ResolvedSceneOptions
  stats: SceneStats
}

export function sampleLocalTerrain(
  field: LocalTerrainField,
  point: LocalPoint,
): number {
  const { bounds, cols, rows, heights, stepX, stepY } = field
  const fx = clamp((point.x - bounds.minX) / Math.max(0.001, stepX), 0, cols - 1)
  const fy = clamp((point.y - bounds.minY) / Math.max(0.001, stepY), 0, rows - 1)
  const x0 = Math.floor(fx)
  const y0 = Math.floor(fy)
  const x1 = Math.min(cols - 1, x0 + 1)
  const y1 = Math.min(rows - 1, y0 + 1)
  const tx = fx - x0
  const ty = fy - y0
  const h00 = heights[y0 * cols + x0] ?? 0
  const h10 = heights[y0 * cols + x1] ?? h00
  const h01 = heights[y1 * cols + x0] ?? h00
  const h11 = heights[y1 * cols + x1] ?? h10
  const top = h00 + (h10 - h00) * tx
  const bottom = h01 + (h11 - h01) * tx
  return top + (bottom - top) * ty
}

function distancePointToSegment(
  point: LocalPoint,
  a: LocalPoint,
  b: LocalPoint,
): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const lengthSq = dx * dx + dy * dy
  const t =
    lengthSq > 0
      ? clamp(
          ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSq,
          0,
          1,
        )
      : 0
  return Math.hypot(point.x - (a.x + dx * t), point.y - (a.y + dy * t))
}

function distanceToRing(point: LocalPoint, ring: LocalPoint[]): number {
  let best = Number.POSITIVE_INFINITY
  for (let index = 0; index < ring.length; index += 1) {
    const next = ring[(index + 1) % ring.length]
    best = Math.min(best, distancePointToSegment(point, ring[index], next))
  }
  return best
}

function computeHeightRange(field: {
  heights: Float32Array
}): { minHeight: number; maxHeight: number } {
  let minHeight = Number.POSITIVE_INFINITY
  let maxHeight = Number.NEGATIVE_INFINITY
  for (const value of field.heights) {
    if (value < minHeight) minHeight = value
    if (value > maxHeight) maxHeight = value
  }
  if (!Number.isFinite(minHeight)) {
    minHeight = 0
    maxHeight = 0
  }
  return { minHeight, maxHeight }
}

function buildLocalTerrainField(
  terrain: TerrainData | null | undefined,
  projection: ReturnType<typeof createRouteUpProjection>,
  clipBounds: Bounds2D,
  baseElevation: number,
): LocalTerrainField {
  // El terreno se extiende más allá de la ventana para que la cámara en
  // perspectiva tenga colinas y horizonte sin cortes visibles.
  const margin = 150
  const bounds = expandBounds(clipBounds, margin)
  const spanX = Math.max(1, bounds.maxX - bounds.minX)
  const spanY = Math.max(1, bounds.maxY - bounds.minY)
  const targetCells = 88
  const step = Math.max(4.5, Math.max(spanX, spanY) / (targetCells - 1))
  const cols = Math.max(2, Math.ceil(spanX / step) + 1)
  const rows = Math.max(2, Math.ceil(spanY / step) + 1)
  const stepX = spanX / (cols - 1)
  const stepY = spanY / (rows - 1)
  const heights = new Float32Array(cols * rows)
  const useTerrain = Boolean(terrain && terrain.source !== 'flat')

  for (let row = 0; row < rows; row += 1) {
    const y = bounds.minY + row * stepY
    for (let col = 0; col < cols; col += 1) {
      const x = bounds.minX + col * stepX
      if (!useTerrain || !terrain) {
        heights[row * cols + col] = 0
        continue
      }
      const [lng, lat] = projection.unproject({ x, y })
      heights[row * cols + col] =
        sampleTerrainElevation(terrain, lng, lat) - baseElevation
    }
  }

  // Una suavizada ligera elimina dientes de 30 m del DEM sin perder laderas.
  if (useTerrain) {
    const smoothed = new Float32Array(heights)
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        let sum = 0
        let weight = 0
        for (let dy = -1; dy <= 1; dy += 1) {
          const rr = row + dy
          if (rr < 0 || rr >= rows) continue
          for (let dx = -1; dx <= 1; dx += 1) {
            const cc = col + dx
            if (cc < 0 || cc >= cols) continue
            const w = dx === 0 && dy === 0 ? 4 : dx === 0 || dy === 0 ? 2 : 1
            sum += heights[rr * cols + cc] * w
            weight += w
          }
        }
        smoothed[row * cols + col] = sum / weight
      }
    }
    heights.set(smoothed)
    // Los DEM abiertos traen picos aislados que el muestreo bilineal convierte
    // en conos; los recortamos contra una base suave antes de dibujar.
    heights.set(
      softenTerrainPeaks(
        heights,
        cols,
        rows,
        Math.max(1, (stepX + stepY) / 2),
      ),
    )
  }

  const range = computeHeightRange({ heights })
  return {
    bounds,
    cols,
    rows,
    heights,
    stepX,
    stepY,
    minHeight: range.minHeight,
    maxHeight: range.maxHeight,
    baseElevation,
    source: terrain?.source ?? 'flat',
    tilesLoaded: terrain?.tilesLoaded ?? 0,
  }
}

function resolveWindow(
  geometry: ManeuverSceneGeometry,
  options: SceneOptions,
) {
  const route = geometry.route
  const first = route[0]
  const last = route[route.length - 1]
  if (!first || !last) {
    return { approach: 50, exit: 50 }
  }
  const kind = geometry.kind
  const defaultApproach =
    kind === 'roundabout' ? 46 : kind === 'bridge' || kind === 'tunnel' ? 110 : 52
  const defaultExit =
    kind === 'roundabout' ? 50 : kind === 'bridge' || kind === 'tunnel' ? 55 : 52
  return {
    approach: options.approachWindowM ?? defaultApproach,
    exit: options.exitWindowM ?? defaultExit,
  }
}

function projectRing(
  ring: Array<[number, number]>,
  project: (lng: number, lat: number) => LocalPoint,
): LocalPoint[] {
  const points = ring.map(([lng, lat]) => project(lng, lat))
  if (
    points.length > 1 &&
    Math.hypot(
      points[0].x - points[points.length - 1].x,
      points[0].y - points[points.length - 1].y,
    ) < 0.02
  ) {
    points.pop()
  }
  return removeDuplicatePoints(points)
}

function localBoundsOfRings(rings: LocalPoint[][]): Bounds2D {
  return boundsOfPoints(rings.flat())
}

function pointInsideBounds(point: LocalPoint, bounds: Bounds2D): boolean {
  return (
    point.x >= bounds.minX &&
    point.x <= bounds.maxX &&
    point.y >= bounds.minY &&
    point.y <= bounds.maxY
  )
}

function hashNumber(value: number): number {
  const x = Math.sin(value * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

function normalize(a: LocalPoint, b: LocalPoint): LocalPoint {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const length = Math.hypot(dx, dy) || 1
  return { x: dx / length, y: dy / length }
}

function buildArrow(
  last: LocalPoint,
  previous: LocalPoint,
  routeHalfWidth: number,
): { arrow: LocalPoint[]; tip: LocalPoint } {
  const direction = normalize(previous, last)
  const normal = { x: -direction.y, y: direction.x }
  const arrowLength = Math.max(8.8, routeHalfWidth * 3.2)
  const wing = routeHalfWidth * 1.85
  const tip = {
    x: last.x + direction.x * arrowLength,
    y: last.y + direction.y * arrowLength,
  }
  const wingCenter = {
    x: last.x - direction.x * Math.min(1.4, routeHalfWidth * 0.45),
    y: last.y - direction.y * Math.min(1.4, routeHalfWidth * 0.45),
  }
  return {
    arrow: [
      tip,
      { x: wingCenter.x + normal.x * wing, y: wingCenter.y + normal.y * wing },
      { x: wingCenter.x - normal.x * wing, y: wingCenter.y - normal.y * wing },
    ],
    tip,
  }
}

export function prepareManeuverScene(
  geometry: ManeuverSceneGeometry,
  vectors: ManeuverVectorData,
  options: SceneOptions = {},
  terrainData?: TerrainData | null,
): PreparedManeuverScene {
  const startedAt =
    typeof performance !== 'undefined' ? performance.now() : Date.now()
  const theme = options.theme ?? 'infra'
  const resolved: ResolvedSceneOptions = {
    approachWindowM: 0,
    exitWindowM: 0,
    contextMeters: options.contextMeters ?? 100,
    routeHalfWidthM: options.routeHalfWidthM ?? 2.15,
    includeBuildings: options.includeBuildings ?? true,
    includeAreas: options.includeAreas ?? true,
    includeSurroundingRoads: options.includeSurroundingRoads ?? true,
    includeVegetation: options.includeVegetation ?? true,
    includeStreetFurniture: options.includeStreetFurniture ?? true,
    includeVehicles: options.includeVehicles ?? true,
    buildingHeightScale:
      options.buildingHeightScale ?? (theme === 'infra' ? 1.55 : 1.7),
    theme,
    camera: options.camera ?? 'auto',
    fovDeg: options.fovDeg ?? 50,
    tiltDeg: options.tiltDeg,
  }
  const windowDefaults = resolveWindow(geometry, options)
  resolved.approachWindowM = windowDefaults.approach
  resolved.exitWindowM = windowDefaults.exit

  const route = geometry.route
  const firstRoute = route[0]
  const lastRoute = route[route.length - 1]
  if (!firstRoute || !lastRoute) {
    throw new Error('La maniobra no tiene geometría de ruta')
  }
  const actionPoint =
    routePointAtDistance(route, geometry.actionDistance) ?? firstRoute
  const projection = createRouteUpProjection(
    { lng: actionPoint.lng, lat: actionPoint.lat },
    geometry.approachBearing,
  )

  const keepManeuverSpan =
    geometry.kind === 'roundabout' ||
    geometry.kind === 'bridge' ||
    geometry.kind === 'tunnel'
  const windowFrom = geometry.actionDistance - resolved.approachWindowM
  // En giros y carriles/rampas el final de la maniobra puede estar cientos de
  // metros después. Encuadramos alrededor de la acción para que la vista no
  // se aleje y la ruta siga leyéndose; glorietas y puentes conservan su span.
  const windowTo =
    (keepManeuverSpan
      ? Math.max(geometry.actionDistance, geometry.endDistance)
      : geometry.actionDistance) + resolved.exitWindowM
  const windowRoute = sliceRouteWindow(route, windowFrom, windowTo)
  const localRoute = windowRoute.map((point) =>
    projection.project(point.lng, point.lat),
  )

  if (localRoute.length < 2) {
    throw new Error('La ventana de maniobra no tiene suficientes puntos')
  }

  const centeredSmooth = smoothPolyline(localRoute, 4)
  const routeCore = centeredSmooth
  const first = centeredSmooth[0]
  const second = centeredSmooth[1]
  const startDirection = normalize(first, second)
  const extensionLength = Math.max(38, resolved.contextMeters * 0.55)
  const extension: LocalPoint = {
    x: first.x - startDirection.x * extensionLength,
    y: first.y - startDirection.y * extensionLength,
  }
  const denseCore = densifyPolyline(centeredSmooth, 2.5)
  const ribbon = smoothPolyline([extension, ...denseCore], 1)
  const last = centeredSmooth[centeredSmooth.length - 1]
  const previous = centeredSmooth[centeredSmooth.length - 2]
  const { arrow, tip } = buildArrow(last, previous, resolved.routeHalfWidthM)

  const routeBounds = boundsOfPoints([
    ...localRoute,
    ...arrow,
    tip,
  ])
  const routeCenter = {
    x: (routeBounds.minX + routeBounds.maxX) / 2,
    y: (routeBounds.minY + routeBounds.maxY) / 2,
  }
  const useActionFocus =
    geometry.kind !== 'bridge' && geometry.kind !== 'tunnel'
  const focus = useActionFocus
    ? projection.project(actionPoint.lng, actionPoint.lat)
    : routeCenter

  const minHalf =
    geometry.kind === 'roundabout' ? 40 : geometry.kind === 'lanes' ? 46 : 46
  let maxReach = 0
  for (const point of [...localRoute, ...arrow, tip]) {
    maxReach = Math.max(
      maxReach,
      Math.abs(point.x - focus.x),
      Math.abs(point.y - focus.y),
    )
  }
  // En glorietas el anillo queda alrededor del punto de acción; el cuadro
  // base no debe crecer con la salida para no encoger la glorieta.
  const frameHalfExtent =
    geometry.kind === 'roundabout'
      ? minHalf
      : Math.max(minHalf, maxReach + 4)

  const framePoints: LocalPoint[] = [
    ...localRoute,
    ...arrow,
    tip,
    {
      x: focus.x - frameHalfExtent,
      y: focus.y - frameHalfExtent,
    },
    {
      x: focus.x + frameHalfExtent,
      y: focus.y + frameHalfExtent,
    },
    {
      x: focus.x - frameHalfExtent,
      y: focus.y + frameHalfExtent,
    },
    {
      x: focus.x + frameHalfExtent,
      y: focus.y - frameHalfExtent,
    },
    ...(options.framePointsLocal ?? []),
  ]

  const clipBounds = expandBounds(
    boundsOfPoints(framePoints),
    resolved.contextMeters,
  )

  const roads: PreparedRoad[] = []
  if (resolved.includeSurroundingRoads) {
    let roadSeed = 0
    for (const road of vectors.roads) {
      if (road.brunnel === 'tunnel') continue
      const localRaw = road.points.map(([lng, lat]) =>
        projection.project(lng, lat),
      )
      if (localRaw.length < 2) continue
      const smoothed = smoothPolyline(localRaw, 1)
      const chunks = clipPolylineToBounds(smoothed, clipBounds)
      let baseHalfWidth = ROAD_HALF_WIDTHS[road.roadClass]
      if (road.ramp) {
        baseHalfWidth = Math.max(
          3.0,
          baseHalfWidth * (road.roadClass === 'motorway' ? 0.64 : 0.74),
        )
      }
      if (
        road.roadClass === 'path' &&
        (road.subclass === 'pedestrian' || road.subclass === 'steps')
      ) {
        baseHalfWidth = 2.0
      }
      for (const chunk of chunks) {
        const points = densifyPolyline(removeDuplicatePoints(chunk), 7)
        if (points.length < 2) continue
        roads.push({
          points,
          halfWidth: baseHalfWidth,
          roadClass: road.roadClass,
          brunnel: road.brunnel,
          layer: road.layer,
          ramp: road.ramp,
          closed: isClosedPolyline(points),
          seed: roadSeed,
          subclass: road.subclass ?? null,
          surface: road.surface ?? null,
          oneway: road.oneway ?? 0,
        })
        roadSeed += 1
      }
    }
  }

  const buildings: PreparedBuilding[] = []
  if (resolved.includeBuildings) {
    let buildingSeed = 0
    const candidates: Array<{
      rings: LocalPoint[][]
      height: number
      minHeight: number
      colour: string | null
      distance: number
    }> = []
    for (const building of vectors.buildings) {
      const rings = building.rings
        .map((ring) => projectRing(ring, projection.project))
        .filter((ring) => ring.length >= 3)
      if (rings.length === 0) continue
      const bounds = localBoundsOfRings(rings)
      if (!boundsOverlap(bounds, clipBounds)) continue
      if (Math.abs(polygonArea(rings[0])) < 16) continue
      const height = Math.min(
        48,
        Math.max(
          3.4,
          Math.max(3, building.height) * resolved.buildingHeightScale,
        ),
      )
      const centroid = {
        x: (bounds.minX + bounds.maxX) / 2,
        y: (bounds.minY + bounds.maxY) / 2,
      }
      candidates.push({
        rings,
        height,
        minHeight: Math.max(0, building.minHeight),
        colour: building.colour ?? null,
        distance: Math.hypot(centroid.x - focus.x, centroid.y - focus.y),
      })
    }
    candidates.sort((a, b) => a.distance - b.distance)
    for (const candidate of candidates.slice(0, 150)) {
      buildings.push({
        rings: candidate.rings,
        height: candidate.height,
        minHeight: candidate.minHeight,
        seed: buildingSeed,
        colour: candidate.colour,
      })
      buildingSeed += 1
    }
  }

  const areas: PreparedArea[] = []
  if (resolved.includeAreas) {
    for (const area of vectors.areas) {
      const rings = area.rings
        .map((ring) => projectRing(ring, projection.project))
        .filter((ring) => ring.length >= 3)
      if (rings.length === 0) continue
      const bounds = localBoundsOfRings(rings)
      if (!boundsOverlap(bounds, clipBounds)) continue
      const minArea =
        area.kind === 'landcover' || area.kind === 'water' ? 18 : 28
      if (Math.abs(polygonArea(rings[0])) < minArea) continue
      areas.push({
        rings,
        kind: area.kind,
        detail: area.detail ?? null,
        subclass: area.subclass ?? null,
      })
    }
  }

  const baseElevation =
    terrainData && terrainData.source !== 'flat'
      ? sampleTerrainElevation(terrainData, actionPoint.lng, actionPoint.lat)
      : 0
  const terrain = buildLocalTerrainField(
    terrainData,
    projection,
    clipBounds,
    baseElevation,
  )

  // Ajusta el terreno bajo cuerpos de agua para que el espejo de agua
  // quede contenido y no flote sobre laderas.
  for (const area of areas) {
    if (area.kind !== 'water') continue
    const outer = area.rings[0]
    const bounds = localBoundsOfRings(area.rings)
    let minEdgeHeight = Number.POSITIVE_INFINITY
    for (const point of outer) {
      minEdgeHeight = Math.min(
        minEdgeHeight,
        sampleLocalTerrain(terrain, point),
      )
    }
    const waterLevel = (Number.isFinite(minEdgeHeight) ? minEdgeHeight : 0) - 0.35
    area.waterLevel = waterLevel
    const outerBounds = bounds
    const bankBuffer = 15
    // Excava no solo el interior del polígono sino una franja de ribera:
    // la malla del terreno es más gruesa que un río y podría taparlo.
    for (let row = 0; row < terrain.rows; row += 1) {
      const y = terrain.bounds.minY + row * terrain.stepY
      if (y < outerBounds.minY - bankBuffer || y > outerBounds.maxY + bankBuffer) {
        continue
      }
      for (let col = 0; col < terrain.cols; col += 1) {
        const x = terrain.bounds.minX + col * terrain.stepX
        if (x < outerBounds.minX - bankBuffer || x > outerBounds.maxX + bankBuffer) {
          continue
        }
        const point = { x, y }
        const inside = pointInRings(point, area.rings)
        const nearBank =
          distanceToRing(point, outer) < bankBuffer
        if (!inside && !nearBank) continue
        const index = row * terrain.cols + col
        const lowered = Math.min(terrain.heights[index], waterLevel - 0.3)
        terrain.heights[index] = lowered
      }
    }
  }
  const terrainRange = computeHeightRange(terrain)
  terrain.minHeight = terrainRange.minHeight
  terrain.maxHeight = terrainRange.maxHeight

  const waterways: PreparedWaterway[] = []
  if (resolved.includeAreas) {
    for (const waterway of vectors.waterways ?? []) {
      if (waterway.brunnel === 'tunnel') continue
      const localRaw = waterway.points.map(([lng, lat]) =>
        projection.project(lng, lat),
      )
      if (localRaw.length < 2) continue
      const smoothed = smoothPolyline(localRaw, 1)
      const chunks = clipPolylineToBounds(smoothed, clipBounds)
      for (const chunk of chunks) {
        const points = densifyPolyline(removeDuplicatePoints(chunk), 8)
        if (points.length < 2) continue
        waterways.push({
          points,
          waterClass: waterway.waterClass,
          intermittent: waterway.intermittent,
        })
      }
    }
  }

  const prepareMs =
    (typeof performance !== 'undefined' ? performance.now() : Date.now()) -
    startedAt
  const stats: SceneStats = {
    roads: roads.length,
    buildings: buildings.length,
    areas: areas.length,
    waterways: waterways.length,
    routePoints: localRoute.length,
    trees: 0,
    terrainSource: terrain.source,
    terrainTiles: terrain.tilesLoaded,
    triangles: 0,
    prepareMs,
  }

  const firstWindowDistance = windowRoute[0]?.distance ?? windowFrom
  const lastWindowDistance =
    windowRoute[windowRoute.length - 1]?.distance ?? windowTo
  return {
    kind: geometry.kind,
    route: {
      ribbon,
      core: routeCore,
      arrow,
      arrowTip: tip,
      startDistance: firstWindowDistance,
      endDistance: Math.max(firstWindowDistance, lastWindowDistance),
    },
    roads,
    buildings,
    areas,
    waterways,
    terrain,
    focus,
    framePoints,
    clipBounds,
    frameHalfExtent,
    options: resolved,
    stats,
  }
}

export function scenePointColorSeed(point: LocalPoint): number {
  return hashNumber(point.x * 0.131 + point.y * 0.217)
}

export function isPointInScene(point: LocalPoint, scene: PreparedManeuverScene) {
  return pointInsideBounds(point, scene.clipBounds)
}
