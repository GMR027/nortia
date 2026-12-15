import type { ManeuverSceneGeometry } from '../maneuverMap'
import {
  boundsOfPoints,
  boundsOverlap,
  clipPolylineToBounds,
  expandBounds,
  isClosedPolyline,
  polygonArea,
  removeDuplicatePoints,
  smoothPolyline,
} from './geometry'
import {
  createRouteUpProjection,
  routePointAtDistance,
  sliceRouteWindow,
} from './projection'
import type {
  Bounds2D,
  LocalPoint,
  ManeuverVectorData,
  RoadClass,
  SceneOptions,
  SceneStats,
  VectorArea,
} from './types'

export const ROAD_TOP_Y = 0.34
export const ROAD_THICKNESS = 0.34
export const ROUTE_TOP_Y = 0.82
export const ROUTE_THICKNESS = 0.42
export const ROAD_MARKING_Y = ROAD_TOP_Y + 0.02

export const ROAD_HALF_WIDTHS: Record<RoadClass, number> = {
  motorway: 9.0,
  trunk: 8.2,
  primary: 7.4,
  secondary: 6.2,
  tertiary: 5.0,
  minor: 3.7,
  service: 2.8,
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
}

export type PreparedBuilding = {
  rings: LocalPoint[][]
  height: number
  minHeight: number
  seed: number
}

export type PreparedArea = {
  rings: LocalPoint[][]
  kind: VectorArea['kind']
}

export type PreparedRoute = {
  /** Ruta suavizada con extensión para salir del cuadro por abajo. */
  ribbon: LocalPoint[]
  /** Ruta visible usada para encuadrar. */
  core: LocalPoint[]
  arrow: LocalPoint[]
  arrowTip: LocalPoint
}

export type PreparedManeuverScene = {
  kind: ManeuverSceneGeometry['kind']
  route: PreparedRoute
  roads: PreparedRoad[]
  buildings: PreparedBuilding[]
  areas: PreparedArea[]
  focus: LocalPoint
  framePoints: LocalPoint[]
  clipBounds: Bounds2D
  frameHalfExtent: number
  options: Required<
    Pick<
      SceneOptions,
      | 'approachWindowM'
      | 'exitWindowM'
      | 'contextMeters'
      | 'routeHalfWidthM'
      | 'includeBuildings'
      | 'includeAreas'
      | 'includeSurroundingRoads'
      | 'buildingHeightScale'
    >
  >
  stats: SceneStats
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
): PreparedManeuverScene {
  const startedAt =
    typeof performance !== 'undefined' ? performance.now() : Date.now()
  const resolved = {
    approachWindowM: 0,
    exitWindowM: 0,
    contextMeters: options.contextMeters ?? 100,
    routeHalfWidthM: options.routeHalfWidthM ?? 2.15,
    includeBuildings: options.includeBuildings ?? true,
    includeAreas: options.includeAreas ?? true,
    includeSurroundingRoads: options.includeSurroundingRoads ?? true,
    buildingHeightScale: options.buildingHeightScale ?? 1.7,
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

  const windowFrom = geometry.actionDistance - resolved.approachWindowM
  const windowTo =
    Math.max(geometry.actionDistance, geometry.endDistance) +
    resolved.exitWindowM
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
  const ribbon = smoothPolyline([extension, ...centeredSmooth], 1)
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
      const localRaw = road.points.map(([lng, lat]) =>
        projection.project(lng, lat),
      )
      if (localRaw.length < 2) continue
      const smoothed = smoothPolyline(localRaw, 1)
      const chunks = clipPolylineToBounds(smoothed, clipBounds)
      for (const chunk of chunks) {
        const points = removeDuplicatePoints(chunk)
        if (points.length < 2) continue
        roads.push({
          points,
          halfWidth: ROAD_HALF_WIDTHS[road.roadClass],
          roadClass: road.roadClass,
          brunnel: road.brunnel,
          layer: road.layer,
          ramp: road.ramp,
          closed: isClosedPolyline(points),
          seed: roadSeed,
        })
        roadSeed += 1
      }
    }
  }

  const buildings: PreparedBuilding[] = []
  if (resolved.includeBuildings) {
    let buildingSeed = 0
    for (const building of vectors.buildings) {
      const rings = building.rings
        .map((ring) => projectRing(ring, projection.project))
        .filter((ring) => ring.length >= 3)
      if (rings.length === 0) continue
      const bounds = localBoundsOfRings(rings)
      if (!boundsOverlap(bounds, clipBounds)) continue
      if (Math.abs(polygonArea(rings[0])) < 18) continue
      const height = Math.min(
        46,
        Math.max(
          4.5,
          Math.max(3, building.height) * resolved.buildingHeightScale,
        ),
      )
      buildings.push({
        rings,
        height,
        minHeight: Math.max(0, building.minHeight),
        seed: buildingSeed,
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
      // Evita polígonos minúsculos de mobiliario.
      if (Math.abs(polygonArea(rings[0])) < 30) continue
      areas.push({ rings, kind: area.kind })
    }
  }

  const prepareMs =
    (typeof performance !== 'undefined' ? performance.now() : Date.now()) -
    startedAt
  const stats: SceneStats = {
    roads: roads.length,
    buildings: buildings.length,
    areas: areas.length,
    routePoints: localRoute.length,
    triangles: 0,
    prepareMs,
  }

  return {
    kind: geometry.kind,
    route: {
      ribbon,
      core: routeCore,
      arrow,
      arrowTip: tip,
    },
    roads,
    buildings,
    areas,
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
