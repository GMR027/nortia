import {
  bearingDegrees,
  clamp,
  distanceMeters,
  type LatLng,
  type LngLat,
} from './geo'
import type { JunctionCandidate, JunctionKind } from './junctionView'
import type { NavigationRoute } from './navigation'

/** Punto de ruta local con su distancia absoluta sobre la ruta completa. */
export type ManeuverRoutePoint = {
  lng: number
  lat: number
  distance: number
}

export type ManeuverSceneGeometry = {
  id: string
  kind: JunctionKind
  route: ManeuverRoutePoint[]
  /** Distancia absoluta donde ocurre la acción (giro, glorieta, salida). */
  actionDistance: number
  /** Distancia absoluta donde termina la acción (fin de glorieta/túnel). */
  endDistance: number
  /** Rumbo de aproximación en grados desde el norte; orienta el mapa route-up. */
  approachBearing: number
  roundaboutExit?: number
}

export type Point2D = {
  x: number
  y: number
}

export type ManeuverProjectedRoutePoint = Point2D & {
  distance: number
}

export type ManeuverArrow = Point2D & {
  /** Grados de rotación SVG; 0 apunta hacia arriba. */
  angle: number
}

export type ManeuverCaptureRequest = {
  key: string
  geometry: ManeuverSceneGeometry
  online: boolean
  /** Tamaño lógico del recuadro donde se mostrará la escena. */
  width: number
  height: number
}

export type ManeuverCapture = {
  key: string
  renderer: 'map'
  /** Dimensiones del viewBox lógico del SVG. */
  viewWidth: number
  viewHeight: number
  imageUrl: string
  route: ManeuverProjectedRoutePoint[]
  routePath: string
  actionPoint: Point2D | null
  arrow: ManeuverArrow
}

const ROUNDABOUT_ENTER = 26
const MAX_ROUNDABOUT_METERS = 300

function toLatLng([lng, lat]: LngLat): LatLng {
  return { lat, lng }
}

function coordinateAtDistance(
  route: NavigationRoute,
  distance: number,
): { point: LngLat; distance: number } {
  const { coordinates, cumulative } = route
  const total = cumulative[cumulative.length - 1] ?? 0
  const target = clamp(distance, 0, total)

  if (coordinates.length === 0) return { point: [0, 0], distance: 0 }

  let low = 0
  let high = coordinates.length - 1
  while (low < high) {
    const middle = Math.floor((low + high) / 2)
    if ((cumulative[middle] ?? 0) < target) low = middle + 1
    else high = middle
  }

  if (low === 0) return { point: coordinates[0], distance: target }

  const fromDistance = cumulative[low - 1] ?? 0
  const toDistance = cumulative[low] ?? fromDistance
  const span = toDistance - fromDistance
  const fraction = span > 0 ? (target - fromDistance) / span : 0
  const a = coordinates[low - 1]
  const b = coordinates[low]

  return {
    point: [
      a[0] + (b[0] - a[0]) * fraction,
      a[1] + (b[1] - a[1]) * fraction,
    ],
    distance: target,
  }
}

function sliceRoute(
  route: NavigationRoute,
  fromDistance: number,
  toDistance: number,
): ManeuverRoutePoint[] {
  const total = route.cumulative[route.cumulative.length - 1] ?? 0
  if (route.coordinates.length < 2 || total <= 0) return []

  const from = clamp(fromDistance, 0, total)
  const to = clamp(Math.max(toDistance, from), 0, total)
  const start = coordinateAtDistance(route, from)
  const end = coordinateAtDistance(route, to)
  const points: ManeuverRoutePoint[] = [
    {
      lng: start.point[0],
      lat: start.point[1],
      distance: from,
    },
  ]

  route.coordinates.forEach((point, index) => {
    const distance = route.cumulative[index] ?? 0
    if (distance <= from + 0.01 || distance >= to - 0.01) return
    points.push({ lng: point[0], lat: point[1], distance })
  })

  const last = points[points.length - 1]
  if (
    !last ||
    Math.abs(last.lng - end.point[0]) > 1e-9 ||
    Math.abs(last.lat - end.point[1]) > 1e-9 ||
    Math.abs(last.distance - to) > 0.01
  ) {
    points.push({
      lng: end.point[0],
      lat: end.point[1],
      distance: to,
    })
  }

  return points
}

function directionBetween(
  from: LngLat,
  to: LngLat,
  fallback = 0,
): number {
  const a = toLatLng(from)
  const b = toLatLng(to)
  if (distanceMeters(a, b) < 0.1) return fallback
  return bearingDegrees(a, b)
}

function approachBearingAt(
  route: NavigationRoute,
  distance: number,
  fromDistance: number,
  toDistance: number,
): number {
  const total = route.cumulative[route.cumulative.length - 1] ?? 0
  const before = coordinateAtDistance(
    route,
    clamp(distance - 28, fromDistance, total),
  ).point
  const at = coordinateAtDistance(
    route,
    clamp(distance, fromDistance, toDistance),
  ).point
  const direct = directionBetween(before, at)
  if (distanceMeters(toLatLng(before), toLatLng(at)) >= 1) return direct

  const start = coordinateAtDistance(route, fromDistance).point
  const ahead = coordinateAtDistance(
    route,
    clamp(fromDistance + 28, fromDistance, toDistance),
  ).point
  return directionBetween(start, ahead)
}

/**
 * Recorta la ruta alrededor de una maniobra y calcula el rumbo de aproximación.
 * El resultado solo depende de la maniobra y la ruta, no del avance del GPS:
 * así la captura del mapa se puede reutilizar durante toda la aproximación.
 */
export function buildManeuverSceneGeometry(
  candidate: JunctionCandidate,
  route: NavigationRoute | null,
  approachMeters = 220,
): ManeuverSceneGeometry | null {
  if (!route || route.coordinates.length < 2) return null

  const total = route.cumulative[route.cumulative.length - 1] ?? 0
  if (total <= 0) return null

  if (
    (candidate.kind === 'tunnel' || candidate.kind === 'bridge') &&
    candidate.surface
  ) {
    const begin = clamp(candidate.surface.beginDistance, 0, total)
    const end = clamp(
      Math.max(candidate.surface.endDistance, begin),
      begin,
      total,
    )
    const sliceStart = Math.max(0, Math.min(begin - 40, end - 260))
    const sliceEnd = Math.min(total, end + 35)
    const points = sliceRoute(route, sliceStart, sliceEnd)
    if (points.length < 2) return null

    const firstPoint = points[0]
    const lastPoint = points[points.length - 1]
    return {
      id: `${candidate.id}:${Math.round(sliceStart)}:${Math.round(sliceEnd)}:${firstPoint.lng.toFixed(5)},${firstPoint.lat.toFixed(5)}:${lastPoint.lng.toFixed(5)},${lastPoint.lat.toFixed(5)}`,
      kind: candidate.kind,
      route: points,
      actionDistance: end,
      endDistance: end,
      approachBearing: approachBearingAt(
        route,
        Math.min(end, sliceStart + 20),
        sliceStart,
        sliceEnd,
      ),
    }
  }

  const maneuver = candidate.maneuver
  if (!maneuver) return null

  const begin = clamp(maneuver.beginDistance, 0, total)
  // En Valhalla `endDistance` es donde empieza la siguiente maniobra, que puede
  // estar a kilómetros. Solo al entrar a una glorieta marca el final real (la
  // salida); en lo demás la acción ocurre en `beginDistance`.
  const end =
    maneuver.type === ROUNDABOUT_ENTER
      ? clamp(maneuver.endDistance, begin, Math.min(total, begin + MAX_ROUNDABOUT_METERS))
      : begin
  const safeApproach = clamp(approachMeters, 60, 320)
  const exitMeters = clamp(safeApproach * 0.58, 55, 125)
  const sliceStart = Math.max(0, begin - safeApproach)
  const sliceEnd = Math.min(total, end + exitMeters)
  const points = sliceRoute(route, sliceStart, sliceEnd)
  if (points.length < 2) return null

  const firstPoint = points[0]
  const lastPoint = points[points.length - 1]
  return {
    id: `${candidate.id}:${Math.round(sliceStart)}:${Math.round(sliceEnd)}:${firstPoint.lng.toFixed(5)},${firstPoint.lat.toFixed(5)}:${lastPoint.lng.toFixed(5)},${lastPoint.lat.toFixed(5)}`,
    kind: candidate.kind,
    route: points,
    actionDistance: begin,
    endDistance: end,
    approachBearing: approachBearingAt(route, begin, sliceStart, sliceEnd),
    ...(candidate.roundaboutExit !== undefined
      ? { roundaboutExit: candidate.roundaboutExit }
      : {}),
  }
}

export type ManeuverCameraFit = {
  center: [number, number]
  zoom: number
  bearing: number
}

const METERS_PER_DEGREE_LAT = 110_540
const METERS_PER_DEGREE_LNG_EQUATOR = 111_320
const WORLD_METERS = 40_075_016.686
const MIN_FIT_ZOOM = 15.6
const MAX_FIT_ZOOM = 18.8

/**
 * Calcula una cámara cenital route-up que encaja la ruta local con márgenes
 * cómodos y deja la aproximación entrando desde abajo.
 */
export function fitManeuverCamera(
  geometry: ManeuverSceneGeometry,
  width: number,
  height: number,
): ManeuverCameraFit {
  const bearing = ((geometry.approachBearing % 360) + 360) % 360
  const radians = (bearing * Math.PI) / 180
  const cosB = Math.cos(radians)
  const sinB = Math.sin(radians)

  const reference = geometry.route[0]
  const lat0 = reference.lat
  const lng0 = reference.lng
  const metersPerLng =
    METERS_PER_DEGREE_LNG_EQUATOR * Math.cos((lat0 * Math.PI) / 180)

  let minU = Number.POSITIVE_INFINITY
  let maxU = Number.NEGATIVE_INFINITY
  let minV = Number.POSITIVE_INFINITY
  let maxV = Number.NEGATIVE_INFINITY

  for (const point of geometry.route) {
    const east = (point.lng - lng0) * metersPerLng
    const north = (point.lat - lat0) * METERS_PER_DEGREE_LAT
    const u = east * cosB - north * sinB
    const v = -(north * cosB + east * sinB)
    minU = Math.min(minU, u)
    maxU = Math.max(maxU, u)
    minV = Math.min(minV, v)
    maxV = Math.max(maxV, v)
  }

  const safeWidth = Math.max(160, width)
  const safeHeight = Math.max(140, height)
  const usableWidth = safeWidth * (1 - 0.11 - 0.16)
  const usableHeight = safeHeight * (1 - 0.11 - 0.12)
  const spanU = Math.max(14, maxU - minU)
  const spanV = Math.max(14, maxV - minV)
  let metersPerPixel = Math.max(
    spanU / usableWidth,
    spanV / usableHeight,
  )

  const worldSizePerPixelAtZoom = (zoom: number) =>
    WORLD_METERS *
    Math.cos((lat0 * Math.PI) / 180) /
    (512 * 2 ** zoom)

  let zoom = Math.log2(
    (WORLD_METERS * Math.cos((lat0 * Math.PI) / 180)) /
      (512 * metersPerPixel),
  )
  zoom = clamp(zoom, MIN_FIT_ZOOM, MAX_FIT_ZOOM)
  metersPerPixel = worldSizePerPixelAtZoom(zoom)

  const centerU = (minU + maxU) / 2
  const centerV = (minV + maxV) / 2
  // La rotación es ortogonal: la inversa coincide con la transpuesta.
  const centerEast = centerU * cosB - centerV * sinB
  const centerNorth = -centerU * sinB - centerV * cosB

  return {
    center: [
      lng0 + centerEast / metersPerLng,
      lat0 + centerNorth / METERS_PER_DEGREE_LAT,
    ],
    zoom,
    bearing,
  }
}

export function projectPointOnRoute(
  route: ManeuverProjectedRoutePoint[],
  distance: number,
): ManeuverArrow | null {
  if (route.length === 0) return null
  if (route.length === 1) {
    return { x: route[0].x, y: route[0].y, angle: 0 }
  }

  const first = route[0]
  const last = route[route.length - 1]
  const target = clamp(distance, first.distance, last.distance)

  let index = 0
  while (
    index < route.length - 2 &&
    route[index + 1].distance < target
  ) {
    index += 1
  }

  const a = route[index]
  const b = route[index + 1]
  const span = b.distance - a.distance
  const fraction = span > 0 ? (target - a.distance) / span : 0
  const dx = b.x - a.x
  const dy = b.y - a.y
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI + 90

  return {
    x: a.x + dx * fraction,
    y: a.y + dy * fraction,
    angle,
  }
}

export function buildProjectedManeuverScene(
  geometry: ManeuverSceneGeometry,
  project: (lng: number, lat: number) => Point2D,
  viewWidth: number,
  viewHeight: number,
): Omit<ManeuverCapture, 'key' | 'renderer' | 'imageUrl'> {
  const route = geometry.route.map((point) => {
    const projected = project(point.lng, point.lat)
    return {
      x: projected.x,
      y: projected.y,
      distance: point.distance,
    }
  })

  const routePath = route
    .map(
      (point, index) =>
        `${index === 0 ? 'M' : 'L'} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`,
    )
    .join(' ')
  const action = projectPointOnRoute(route, geometry.actionDistance)
  const end = projectPointOnRoute(
    route,
    route[route.length - 1]?.distance ?? geometry.endDistance,
  )

  return {
    viewWidth,
    viewHeight,
    route,
    routePath,
    actionPoint: action ? { x: action.x, y: action.y } : null,
    arrow: end ?? { x: 0, y: 0, angle: 0 },
  }
}

export function maneuverProgressFraction(
  distance: number,
  initialDistance: number,
): number {
  if (!Number.isFinite(distance) || !Number.isFinite(initialDistance)) {
    return 0
  }
  if (initialDistance <= 0) return 0
  return clamp(distance / initialDistance, 0, 1)
}
