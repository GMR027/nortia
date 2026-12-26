import {
  decodeValhallaShape,
  type RoutePoint,
  type ValhallaTraceEdge,
  type ValhallaTrip,
} from '@nortia/shared'
import {
  angleDifference,
  bearingDegrees,
  clamp,
  distanceMeters,
  projectOnSegment,
  type LatLng,
  type LngLat,
} from './geo'

export type GpsMode = 'high' | 'low'

export type NavigationMapView = {
  zoom: number
  latitude: number
  bearing: number
}

export type NavigationLane = {
  directions: number
  valid?: number
  active?: number
}

export type NavigationManeuver = {
  id: string
  type: number
  instruction: string
  verbal: string
  /** La siguiente maniobra llega enseguida. */
  chained?: boolean
  legIndex: number
  beginIndex: number
  endIndex: number
  beginDistance: number
  endDistance: number
  time: number
  streetName?: string
  beginStreetName?: string
  lanes?: NavigationLane[]
  tunnel?: boolean
  bridge?: boolean
  roundaboutExit?: number
}

export type NavigationSurfaceKind = 'tunnel' | 'bridge'

export type NavigationSurface = {
  kind: NavigationSurfaceKind
  beginIndex: number
  endIndex: number
  beginDistance: number
  endDistance: number
  name?: string
}

export type NavigationLeg = {
  index: number
  startIndex: number
  endIndex: number
  startDistance: number
  endDistance: number
}

export type NavigationRoute = {
  coordinates: LngLat[]
  cumulative: number[]
  totalDistance: number
  totalTime: number
  legs: NavigationLeg[]
  maneuvers: NavigationManeuver[]
}

export type NavigationProgress = {
  position: LatLng
  heading: number | null
  distanceAlong: number
  distanceFromRoute: number
  progress: number
  legIndex: number
  currentManeuver: NavigationManeuver | null
  nextManeuver: NavigationManeuver | null
  /** Maniobra encadenada a la próxima, si llega enseguida. */
  followingManeuver: NavigationManeuver | null
  distanceToNext: number
  currentStreet?: string
  remainingDistance: number
  remainingTime: number
  distanceToDestination: number
  eta: Date
  arrived: boolean
}

export const ARRIVAL_BASE_RADIUS_M = 25
export const ARRIVAL_MAX_RADIUS_M = 75

/**
 * Radio para considerar que llegamos al destino. Parte de 25 m y crece con
 * la precisión del GPS, con un tope para no marcar llegadas antes de tiempo.
 */
export function arrivalThreshold(accuracy = 0): number {
  const safeAccuracy =
    Number.isFinite(accuracy) && accuracy > 0 ? accuracy : 0
  return Math.min(
    ARRIVAL_MAX_RADIUS_M,
    Math.max(ARRIVAL_BASE_RADIUS_M, safeAccuracy * 1.5),
  )
}

function toLatLng([lng, lat]: LngLat): LatLng {
  return { lat, lng }
}

function safeIndex(index: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, index))
}

/**
 * Convierte el trip de Valhalla en una geometría con distancias acumuladas
 * y maniobras listas para navegar.
 */
export function buildNavigationRoute(trip: ValhallaTrip): NavigationRoute | null {
  const coordinates: LngLat[] = []
  const cumulative: number[] = []
  const legs: NavigationLeg[] = []
  const maneuvers: NavigationManeuver[] = []
  let total = 0

  trip.legs.forEach((leg, legIndex) => {
    const points = decodeValhallaShape(leg.shape)
    if (points.length === 0) return

    const startIndex = coordinates.length

    points.forEach((point) => {
      if (coordinates.length > 0) {
        const previous = toLatLng(coordinates[coordinates.length - 1])
        const current = toLatLng(point)
        total += distanceMeters(previous, current)
      } else {
        total = 0
      }

      coordinates.push(point)
      cumulative.push(total)
    })

    const endIndex = coordinates.length - 1
    legs.push({
      index: legIndex,
      startIndex,
      endIndex,
      startDistance: cumulative[startIndex] ?? 0,
      endDistance: cumulative[endIndex] ?? total,
    })

    ;(leg.maneuvers ?? []).forEach((maneuver, maneuverIndex) => {
      const rawBegin = startIndex + (maneuver.begin_shape_index ?? 0)
      const rawEnd = startIndex + (maneuver.end_shape_index ?? rawBegin - startIndex)
      const beginIndex = safeIndex(rawBegin, startIndex, endIndex)
      const endIndexSafe = safeIndex(
        Math.max(rawEnd, beginIndex),
        beginIndex,
        endIndex,
      )
      const instruction = maneuver.instruction?.trim() ?? ''
      const beginStreetName =
        maneuver.begin_street_names?.[0] ?? maneuver.street_names?.[0]
      const lanes = Array.isArray(maneuver.lanes)
        ? maneuver.lanes
            .filter(
              (lane): lane is { directions?: number; valid?: number; active?: number } =>
                Boolean(lane) && typeof lane === 'object',
            )
            .map((lane) => ({
              directions:
                typeof lane.directions === 'number' ? lane.directions : 0,
              ...(typeof lane.valid === 'number' ? { valid: lane.valid } : {}),
              ...(typeof lane.active === 'number'
                ? { active: lane.active }
                : {}),
            }))
            .filter((lane) => lane.directions !== 0)
        : []

      maneuvers.push({
        id: `${legIndex}-${maneuverIndex}-${beginIndex}`,
        type: maneuver.type ?? 0,
        instruction,
        verbal:
          maneuver.verbal_pre_transition_instruction?.trim() || instruction,
        ...(maneuver.verbal_multi_cue === true ? { chained: true } : {}),
        legIndex,
        beginIndex,
        endIndex: endIndexSafe,
        beginDistance: cumulative[beginIndex] ?? 0,
        endDistance: cumulative[endIndexSafe] ?? cumulative[endIndex] ?? 0,
        time: maneuver.time ?? 0,
        ...(maneuver.street_names?.[0]
          ? { streetName: maneuver.street_names[0] }
          : {}),
        ...(beginStreetName ? { beginStreetName } : {}),
        ...(lanes.length > 0 ? { lanes } : {}),
        ...(maneuver.tunnel === true || maneuver.has_tunnel === true
          ? { tunnel: true }
          : {}),
        ...(maneuver.bridge === true || maneuver.has_bridge === true
          ? { bridge: true }
          : {}),
        ...(typeof maneuver.roundabout_exit_count === 'number'
          ? { roundaboutExit: maneuver.roundabout_exit_count }
          : {}),
      })
    })
  })

  if (coordinates.length < 2 || total <= 0) return null

  if (maneuvers.length === 0) {
    maneuvers.push({
      id: 'destination',
      type: 4,
      instruction: '',
      verbal: '',
      legIndex: Math.max(0, legs.length - 1),
      beginIndex: coordinates.length - 1,
      endIndex: coordinates.length - 1,
      beginDistance: total,
      endDistance: total,
      time: 0,
    })
  }

  maneuvers.sort((a, b) => a.beginDistance - b.beginDistance)

  return {
    coordinates,
    cumulative,
    totalDistance: total,
    totalTime: trip.summary.time,
    legs,
    maneuvers,
  }
}

type RouteMatch = {
  index: number
  distanceAlong: number
  distance: number
}

const MATCH_BACK_M = 150
const MATCH_AHEAD_M = 1_500
const MATCH_FREE_M = 30
const MATCH_JUMP_COST = 0.1
const MATCH_BACK_COST = 0.3
const MATCH_TIE_M = 15

/**
 * Ubica la posición sobre la ruta. Una ruta circular, de ida y vuelta o con
 * cruces pasa varias veces por el mismo sitio: con `previousAlong` se prefiere
 * el tramo que continúa el avance y, sin él, la primera pasada.
 */
export function matchRoute(
  route: NavigationRoute,
  position: LatLng,
  accuracy = 0,
  previousAlong: number | null = null,
): RouteMatch {
  const segments = route.coordinates.length - 1
  const matchAt = (index: number): RouteMatch => {
    const projection = projectOnSegment(
      position,
      toLatLng(route.coordinates[index]),
      toLatLng(route.coordinates[index + 1]),
    )
    const from = route.cumulative[index]
    const to = route.cumulative[index + 1]
    return {
      index,
      distanceAlong: clamp(
        from + (to - from) * projection.t,
        0,
        route.totalDistance,
      ),
      distance: projection.distance,
    }
  }

  if (previousAlong !== null) {
    let best: RouteMatch | null = null
    let bestCost = Number.POSITIVE_INFINITY

    for (let index = 0; index < segments; index += 1) {
      if (route.cumulative[index + 1] < previousAlong - MATCH_BACK_M) continue
      if (route.cumulative[index] > previousAlong + MATCH_AHEAD_M) break
      const match = matchAt(index)
      const advance = match.distanceAlong - previousAlong
      // Adelantarse mucho cuesta; retroceder cuesta más, o al dar la vuelta en
      // un camino de ida y regreso se quedaría en el tramo de ida.
      const cost =
        match.distance +
        Math.max(0, advance - MATCH_FREE_M) * MATCH_JUMP_COST +
        Math.max(0, -advance) * MATCH_BACK_COST
      if (cost < bestCost) {
        bestCost = cost
        best = match
      }
    }

    if (best && !isOffRoute(best.distance, accuracy)) return best
  }

  const matches = Array.from({ length: segments }, (_, index) => matchAt(index))
  const nearest = matches.reduce(
    (minimum, match) => Math.min(minimum, match.distance),
    Number.POSITIVE_INFINITY,
  )
  const first = matches.findIndex(
    (match) => match.distance <= nearest + MATCH_TIE_M,
  )
  let best = matches[first]
  for (let index = first + 1; index < segments; index += 1) {
    if (matches[index].distance > nearest + MATCH_TIE_M) break
    if (matches[index].distance < best.distance) best = matches[index]
  }
  return best
}

/**
 * Calcula el avance del usuario sobre la ruta, la próxima maniobra,
 * la vía actual, el tiempo restante y la ETA.
 */
export function getNavigationProgress(
  route: NavigationRoute,
  position: LatLng,
  heading: number | null,
  now = Date.now(),
  accuracy = 0,
  previousAlong: number | null = null,
): NavigationProgress {
  const segment = matchRoute(route, position, accuracy, previousAlong)
  const { distanceAlong } = segment

  const legIndex =
    route.legs.find((leg) => distanceAlong <= leg.endDistance + 1)?.index ??
    Math.max(0, route.legs.length - 1)

  const currentManeuver =
    [...route.maneuvers]
      .reverse()
      .find((maneuver) => maneuver.beginDistance <= distanceAlong + 5) ?? null

  const nextManeuver =
    route.maneuvers.find(
      (maneuver) =>
        maneuver.type !== 1 && maneuver.beginDistance > distanceAlong + 2,
    ) ?? null

  const followingManeuver = nextManeuver?.chained
    ? (route.maneuvers[route.maneuvers.indexOf(nextManeuver) + 1] ?? null)
    : null

  const remainingDistance = Math.max(0, route.totalDistance - distanceAlong)
  const destination = toLatLng(route.coordinates[route.coordinates.length - 1])
  const distanceToDestination = distanceMeters(position, destination)
  const arrivalRadius = arrivalThreshold(accuracy)
  const progressRatio =
    route.totalDistance > 0 ? distanceAlong / route.totalDistance : 1
  // Evita marcar llegada si la ruta pasa cerca del destino a mitad del camino.
  const nearRouteEnd =
    remainingDistance <= arrivalRadius * 2 || progressRatio >= 0.98
  const arrived =
    (distanceToDestination <= arrivalRadius && nearRouteEnd) ||
    (remainingDistance <= arrivalRadius &&
      segment.distance <= arrivalRadius)
  const distanceToNext = nextManeuver
    ? Math.max(0, nextManeuver.beginDistance - distanceAlong)
    : remainingDistance

  let remainingTime = 0

  for (const maneuver of route.maneuvers) {
    if (maneuver.endDistance <= distanceAlong) continue

    if (maneuver.beginDistance >= distanceAlong) {
      remainingTime += maneuver.time
      continue
    }

    const span = Math.max(1, maneuver.endDistance - maneuver.beginDistance)
    const used = clamp(distanceAlong - maneuver.beginDistance, 0, span)
    remainingTime += maneuver.time * (1 - used / span)
  }

  if (remainingTime <= 0 && route.totalDistance > 0) {
    remainingTime = route.totalTime * (remainingDistance / route.totalDistance)
  }

  const segmentHeading =
    route.coordinates[segment.index + 1] !== undefined
      ? bearingDegrees(
          toLatLng(route.coordinates[segment.index]),
          toLatLng(route.coordinates[segment.index + 1]),
        )
      : null

  return {
    position,
    heading: heading ?? segmentHeading,
    distanceAlong,
    distanceFromRoute: segment.distance,
    progress: clamp(distanceAlong / route.totalDistance, 0, 1),
    legIndex,
    currentManeuver,
    nextManeuver,
    followingManeuver,
    distanceToNext,
    ...(currentManeuver?.streetName || currentManeuver?.beginStreetName
      ? {
          currentStreet:
            currentManeuver.streetName ?? currentManeuver.beginStreetName,
        }
      : {}),
    remainingDistance,
    remainingTime,
    distanceToDestination,
    eta: new Date(now + remainingTime * 1000),
    arrived,
  }
}

/** Coordenada final del viaje, usando la geometría o la última parada. */
export function tripDestination(trip: ValhallaTrip): LatLng | null {
  for (let index = trip.legs.length - 1; index >= 0; index -= 1) {
    const coordinates = decodeValhallaShape(trip.legs[index].shape)
    const last = coordinates[coordinates.length - 1]
    if (last) return toLatLng(last)
  }

  const location = trip.locations?.[trip.locations.length - 1]
  return location ? { lat: location.lat, lng: location.lon } : null
}

/** Cada cuánto se comprueba el desvío durante la navegación. */
export const OFF_ROUTE_CHECK_INTERVAL_MS = 10_000
/** Espera mínima antes de otro recálculo automático fallido. */
export const OFF_ROUTE_RETRY_COOLDOWN_MS = 30_000

/**
 * Umbral de desvío: 50 m o el doble de la precisión del GPS si es peor.
 * En simple: no marcamos fuera de ruta por el ruido normal del GPS.
 */
export function deviationThreshold(accuracy: number): number {
  return Math.max(50, (Number.isFinite(accuracy) ? accuracy : 0) * 2)
}

export function isOffRoute(
  distanceFromRoute: number,
  accuracy: number,
): boolean {
  return distanceFromRoute > deviationThreshold(accuracy)
}

export function canAutoRecalculate(
  lastAttemptAt: number | null,
  now = Date.now(),
): boolean {
  return (
    lastAttemptAt === null ||
    now - lastAttemptAt >= OFF_ROUTE_RETRY_COOLDOWN_MS
  )
}

export type GpsModeResult = {
  mode: GpsMode
  straightSamples: number
}

/**
 * Cambia entre GPS de 1 Hz y GPS cada 3 s según la variación del rumbo.
 * Tres muestras seguidas con menos de 10° activan el ahorro.
 */
export function nextGpsMode(
  mode: GpsMode,
  previousHeading: number | null,
  heading: number | null,
  straightSamples: number,
): GpsModeResult {
  if (previousHeading === null || heading === null) {
    return { mode, straightSamples: 0 }
  }

  const delta = angleDifference(previousHeading, heading)

  if (mode === 'low') {
    return delta >= 10
      ? { mode: 'high', straightSamples: 0 }
      : { mode: 'low', straightSamples: Math.min(straightSamples + 1, 999) }
  }

  if (delta < 10) {
    const next = straightSamples + 1
    return next >= 3
      ? { mode: 'low', straightSamples: 0 }
      : { mode: 'high', straightSamples: next }
  }

  return { mode: 'high', straightSamples: 0 }
}

/** La voz se dispara una sola vez al entrar en los últimos 400 m. */
export function shouldAnnounce(
  distanceMeters: number,
  alreadyAnnounced: boolean,
): boolean {
  return !alreadyAnnounced && distanceMeters <= 400 && distanceMeters > 15
}

export type ManeuverIconName =
  | 'left'
  | 'right'
  | 'slight-left'
  | 'slight-right'
  | 'sharp-left'
  | 'sharp-right'
  | 'straight'
  | 'uturn'
  | 'roundabout'
  | 'destination'
  | 'merge'
  | 'ferry'
  | 'default'

export function maneuverIconName(type: number): ManeuverIconName {
  switch (type) {
    case 2:
    case 10:
    case 18:
    case 20:
    case 23:
      return 'right'
    case 9:
    case 38:
      return 'slight-right'
    case 11:
      return 'sharp-right'
    case 3:
    case 15:
    case 19:
    case 21:
    case 24:
      return 'left'
    case 16:
    case 39:
      return 'slight-left'
    case 14:
      return 'sharp-left'
    case 12:
    case 13:
      return 'uturn'
    case 26:
    case 27:
      return 'roundabout'
    case 4:
    case 5:
    case 6:
      return 'destination'
    case 25:
      return 'merge'
    case 28:
    case 29:
      return 'ferry'
    case 1:
    case 7:
    case 8:
    case 17:
    case 22:
      return 'straight'
    default:
      return 'default'
  }
}

/**
 * Puntos para recalcular: la posición actual, la parada de la pierna actual
 * y las paradas que quedan hasta el destino.
 */
/**
 * Recorta la geometría de la ruta desde el inicio hasta el progreso indicado.
 * En simple: la línea brillante empieza donde va el auto y no detrás de él.
 */
export function trimTripShapes(
  trip: ValhallaTrip,
  progress: number,
): LngLat[][] {
  const legs = trip.legs
    .map((leg) => decodeValhallaShape(leg.shape))
    .filter((coordinates) => coordinates.length >= 2)

  if (legs.length === 0) return []

  const legLengths = legs.map((coordinates) => {
    let length = 0
    for (let index = 0; index < coordinates.length - 1; index += 1) {
      length += distanceMeters(
        toLatLng(coordinates[index]),
        toLatLng(coordinates[index + 1]),
      )
    }
    return length
  })
  const total = legLengths.reduce((sum, length) => sum + length, 0)

  if (!Number.isFinite(progress) || progress <= 0 || total <= 0) return legs
  if (progress >= 1) return []

  let skip = clamp(progress, 0, 1) * total
  const trimmed: LngLat[][] = []

  legs.forEach((coordinates, legIndex) => {
    const legLength = legLengths[legIndex]
    if (skip >= legLength) {
      skip -= legLength
      return
    }

    const kept: LngLat[] = []
    const pushPoint = (point: LngLat) => {
      const last = kept[kept.length - 1]
      if (!last || last[0] !== point[0] || last[1] !== point[1]) {
        kept.push(point)
      }
    }

    let accumulated = 0
    for (let index = 0; index < coordinates.length - 1; index += 1) {
      const a = coordinates[index]
      const b = coordinates[index + 1]
      const segmentLength = distanceMeters(toLatLng(a), toLatLng(b))

      if (skip > accumulated + segmentLength) {
        accumulated += segmentLength
        continue
      }

      const t =
        segmentLength > 0
          ? clamp((skip - accumulated) / segmentLength, 0, 1)
          : 0
      pushPoint([
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
      ])
      for (let rest = index + 1; rest < coordinates.length; rest += 1) {
        pushPoint(coordinates[rest])
      }
      break
    }

    if (kept.length >= 2) trimmed.push(kept)
    skip = 0
  })

  return trimmed
}

export function remainingTripPoints(
  trip: ValhallaTrip,
  legIndex: number,
  current: LatLng,
): RoutePoint[] {
  const locations = trip.locations ?? []
  const remaining = locations.slice(Math.max(0, legIndex + 1))
  const target = remaining.length > 0 ? remaining : locations.slice(-1)

  return [
    { lat: current.lat, lng: current.lng },
    ...target.map((location) => ({
      lat: location.lat,
      lng: location.lon,
      ...(location.name ? { name: location.name } : {}),
    })),
  ]
}

/**
 * Convierte los tramos de túneles y puentes que devuelve trace_attributes
 * en distancias sobre la ruta completa. Se usa solo como pista visual.
 */
export function buildNavigationSurfaces(
  route: NavigationRoute,
  edgesByLeg: ValhallaTraceEdge[][],
): NavigationSurface[] {
  const surfaces: NavigationSurface[] = []

  edgesByLeg.forEach((edges, legIndex) => {
    const leg =
      route.legs.find((item) => item.index === legIndex) ??
      route.legs[legIndex]

    if (!leg) return

    for (const edge of edges) {
      if (edge.tunnel !== true && edge.bridge !== true) continue

      const rawBegin = leg.startIndex + (edge.begin_shape_index ?? 0)
      const rawEnd =
        leg.startIndex + (edge.end_shape_index ?? rawBegin - leg.startIndex)
      const beginIndex = safeIndex(rawBegin, leg.startIndex, leg.endIndex)
      const endIndex = safeIndex(
        Math.max(rawEnd, beginIndex),
        beginIndex,
        leg.endIndex,
      )

      if (endIndex <= beginIndex) continue

      const kind: NavigationSurfaceKind =
        edge.tunnel === true ? 'tunnel' : 'bridge'
      const name = edge.names?.[0]
      const surface: NavigationSurface = {
        kind,
        beginIndex,
        endIndex,
        beginDistance: route.cumulative[beginIndex] ?? 0,
        endDistance: route.cumulative[endIndex] ?? 0,
        ...(name ? { name } : {}),
      }

      const previous = surfaces[surfaces.length - 1]
      if (
        previous &&
        previous.kind === surface.kind &&
        previous.endIndex === surface.beginIndex &&
        previous.name === surface.name
      ) {
        previous.endIndex = surface.endIndex
        previous.endDistance = surface.endDistance
      } else {
        surfaces.push(surface)
      }
    }
  })

  return surfaces.sort((a, b) => a.beginDistance - b.beginDistance)
}
