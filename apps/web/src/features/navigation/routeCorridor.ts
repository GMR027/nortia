import {
  decodeValhallaShape,
  type ValhallaTraceEdge,
  type ValhallaTrip,
} from '@nortia/shared'
import {
  clamp,
  distanceMeters,
  projectOnSegment,
  type LngLat,
} from './geo'

const METERS_PER_DEGREE_LAT = 111_195

type XY = { x: number; y: number }

type Reference = { lng: number; lat: number; metersPerLng: number }

export type CorridorPolygonFeature = {
  type: 'Feature'
  geometry: {
    type: 'Polygon'
    coordinates: Array<Array<[number, number]>>
  }
  properties: Record<string, never>
}

export type CorridorMarkingKind = 'edge'

/** Marca vial plana; las líneas soportan giros sin auto-intersectarse. */
export type CorridorMarkingFeature = {
  type: 'Feature'
  geometry: {
    type: 'LineString'
    coordinates: Array<[number, number]>
  }
  properties: { kind: CorridorMarkingKind }
}

export type CorridorFeatureCollection<
  Feature extends { type: 'Feature' },
> = {
  type: 'FeatureCollection'
  features: Feature[]
}

export type CorridorTreeFeature = {
  type: 'Feature'
  geometry: {
    type: 'Polygon'
    coordinates: Array<Array<[number, number]>>
  }
  properties: {
    kind: 'canopy' | 'trunk'
    base: number
    height: number
    /** Variación de tono para que el arbolado no sea uniforme. */
    shade?: number
  }
}

export type RouteCorridor = {
  deck: CorridorFeatureCollection<CorridorPolygonFeature>
  markings: CorridorFeatureCollection<CorridorMarkingFeature>
  trees: CorridorFeatureCollection<CorridorTreeFeature>
}

/** Tramo de ruta con sus atributos viales reales cuando existen. */
export type CorridorSegmentInput = {
  coordinates: LngLat[]
  lanes?: number | null
  roadClass?: string | null
  bridge?: boolean
  tunnel?: boolean
  /** Distancia absoluta desde el inicio de la ruta (para anclar árboles). */
  startDistance?: number
}

export type RouteCorridorOptions = {
  /** Ancho total de la cinta de calzada en metros. */
  roadWidthMeters?: number
  /** Solo dibujamos el tramo próximo para no cargar el mapa. */
  maxDistanceMeters?: number
  /** Longitud máxima de los segmentos al suavizar la polilínea. */
  maxSegmentMeters?: number
  /** Separación entre árboles procedurales en metros. */
  treeSpacingMeters?: number
  /** Distancia del borde de la calzada a los árboles en metros. */
  treeOffsetMeters?: number
  /** Radio de redondeo de las esquinas en los cambios de dirección. */
  cornerRadiusMeters?: number
}

const DEFAULTS: Required<RouteCorridorOptions> = {
  roadWidthMeters: 4.4,
  maxDistanceMeters: 3_000,
  maxSegmentMeters: 12,
  treeSpacingMeters: 34,
  treeOffsetMeters: 1.8,
  cornerRadiusMeters: 10,
}


type NormalizedSegment = {
  coordinates: LngLat[]
  lanes: number
  roadClass: string | null
  bridge: boolean
  tunnel: boolean
  startDistance: number
}

type RoadLine = { coordinates: LngLat[]; halfWidth: number }

function toLatLng([lng, lat]: LngLat): { lat: number; lng: number } {
  return { lat, lng }
}

function interpolate(a: LngLat, b: LngLat, fraction: number): LngLat {
  return [
    a[0] + (b[0] - a[0]) * fraction,
    a[1] + (b[1] - a[1]) * fraction,
  ]
}

function cumulativeDistances(coordinates: LngLat[]): number[] {
  const cumulative: number[] = [0]
  for (let index = 1; index < coordinates.length; index += 1) {
    cumulative.push(
      cumulative[index - 1] +
        distanceMeters(
          toLatLng(coordinates[index - 1]),
          toLatLng(coordinates[index]),
        ),
    )
  }
  return cumulative
}

function pointAtDistance(
  coordinates: LngLat[],
  cumulative: number[],
  distance: number,
): LngLat {
  const total = cumulative[cumulative.length - 1] ?? 0
  if (distance <= 0 || coordinates.length < 2) return coordinates[0]
  if (distance >= total) return coordinates[coordinates.length - 1]

  for (let index = 0; index < coordinates.length - 1; index += 1) {
    const from = cumulative[index]
    const to = cumulative[index + 1]
    if (distance <= to) {
      const span = to - from
      const fraction = span > 0 ? (distance - from) / span : 0
      return interpolate(coordinates[index], coordinates[index + 1], fraction)
    }
  }
  return coordinates[coordinates.length - 1]
}

function pushUnique(points: LngLat[], point: LngLat) {
  const previous = points[points.length - 1]
  if (
    !previous ||
    Math.abs(previous[0] - point[0]) > 1e-12 ||
    Math.abs(previous[1] - point[1]) > 1e-12
  ) {
    points.push(point)
  }
}

/** Extrae la subtrama entre dos distancias (en metros) de una polilínea. */
function subPolyline(
  coordinates: LngLat[],
  cumulative: number[],
  fromDistance: number,
  toDistance: number,
): LngLat[] {
  const total = cumulative[cumulative.length - 1] ?? 0
  const from = clamp(fromDistance, 0, total)
  const to = clamp(toDistance, 0, total)
  if (coordinates.length < 2 || to - from <= 0.05) return []

  const points: LngLat[] = []
  pushUnique(points, pointAtDistance(coordinates, cumulative, from))
  for (let index = 1; index < coordinates.length - 1; index += 1) {
    if (cumulative[index] > from && cumulative[index] < to) {
      pushUnique(points, coordinates[index])
    }
  }
  pushUnique(points, pointAtDistance(coordinates, cumulative, to))
  return points
}

function clipCoordinatesToBudget(
  coordinates: LngLat[],
  budget: number,
): { coordinates: LngLat[]; used: number } {
  if (coordinates.length < 2 || budget <= 0) {
    return { coordinates: [], used: 0 }
  }

  const kept: LngLat[] = [coordinates[0]]
  let remaining = budget
  let used = 0

  for (let index = 0; index < coordinates.length - 1; index += 1) {
    const a = coordinates[index]
    const b = coordinates[index + 1]
    const segment = distanceMeters(toLatLng(a), toLatLng(b))
    if (segment <= 0) continue

    if (segment <= remaining) {
      kept.push(b)
      remaining -= segment
      used += segment
      if (remaining <= 0) break
    } else {
      kept.push(interpolate(a, b, remaining / segment))
      used += remaining
      remaining = 0
      break
    }
  }

  return { coordinates: kept.length >= 2 ? kept : [], used }
}

/** Corta las polilíneas para conservar solo los primeros metros de ruta. */
export function clipShapesToDistance(
  shapes: LngLat[][],
  maxDistanceMeters: number,
): LngLat[][] {
  let remaining = Math.max(0, maxDistanceMeters)
  const clipped: LngLat[][] = []

  for (const shape of shapes) {
    if (remaining <= 0) break
    const result = clipCoordinatesToBudget(shape, remaining)
    if (result.coordinates.length >= 2) clipped.push(result.coordinates)
    remaining -= result.used
  }

  return clipped
}

function clipSegmentsToBudget(
  segments: NormalizedSegment[],
  maxDistanceMeters: number,
): NormalizedSegment[] {
  let remaining = Math.max(0, maxDistanceMeters)
  const clipped: NormalizedSegment[] = []

  for (const segment of segments) {
    if (remaining <= 0) break
    const result = clipCoordinatesToBudget(segment.coordinates, remaining)
    if (result.coordinates.length >= 2) {
      clipped.push({ ...segment, coordinates: result.coordinates })
    }
    remaining -= result.used
  }

  return clipped
}

/** Lee el número de carriles que OSM/Valhalla exponga para un tramo. */
export function parseLaneCount(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const rounded = Math.round(value)
    return rounded >= 1 ? clamp(rounded, 1, 6) : null
  }

  if (typeof value === 'string') {
    const first = value.trim().split(/[;|,]/)[0]?.trim()
    if (!first) return null
    const parsed = Number.parseInt(first, 10)
    if (!Number.isFinite(parsed) || parsed < 1) return null
    return clamp(parsed, 1, 6)
  }

  return null
}

/** Si OSM no trae carriles, estimamos por jerarquía vial sin inventar datos finos. */
export function lanesForRoadClass(
  roadClass: string | null | undefined,
): number | null {
  const value = roadClass?.trim().toLowerCase()
  if (!value) return null

  if (
    value === 'motorway' ||
    value === 'motorway_link' ||
    value === 'trunk' ||
    value === 'trunk_link' ||
    value === 'primary' ||
    value === 'primary_link'
  ) {
    return 4
  }

  if (
    value === 'secondary' ||
    value === 'secondary_link' ||
    value === 'tertiary' ||
    value === 'tertiary_link' ||
    value === 'residential' ||
    value === 'unclassified' ||
    value === 'service' ||
    value === 'living_street'
  ) {
    return 3
  }

  return null
}

function normalizeSegments(
  segments: CorridorSegmentInput[],
): NormalizedSegment[] {
  const normalized: NormalizedSegment[] = []

  for (const segment of segments) {
    if (segment.coordinates.length < 2) continue

    const lanes = clamp(
      parseLaneCount(segment.lanes) ??
        lanesForRoadClass(segment.roadClass) ??
        1,
      1,
      6,
    )

    const previous = normalized[normalized.length - 1]
    const last = previous?.coordinates[previous.coordinates.length - 1]
    const first = segment.coordinates[0]
    const connected =
      previous &&
      last &&
      Math.abs(last[0] - first[0]) <= 1e-9 &&
      Math.abs(last[1] - first[1]) <= 1e-9

    if (
      previous &&
      connected &&
      previous.lanes === lanes &&
      previous.roadClass === (segment.roadClass ?? null) &&
      previous.bridge === Boolean(segment.bridge) &&
      previous.tunnel === Boolean(segment.tunnel)
    ) {
      // Une tramos contiguos con los mismos atributos para evitar costuras.
      for (let index = 1; index < segment.coordinates.length; index += 1) {
        pushUnique(previous.coordinates, segment.coordinates[index])
      }
    } else {
      normalized.push({
        coordinates: [...segment.coordinates],
        lanes,
        roadClass: segment.roadClass ?? null,
        bridge: Boolean(segment.bridge),
        tunnel: Boolean(segment.tunnel),
        startDistance: segment.startDistance ?? 0,
      })
    }
  }

  return normalized
}

/**
 * Construye tramos con atributos reales a partir del trip y de trace_attributes.
 * Si trace_attributes no trajo aristas, devuelve la ruta restante como un tramo.
 */
export function buildCorridorSegments(
  trip: ValhallaTrip,
  progress: number,
  edgesByLeg: ValhallaTraceEdge[][] = [],
): CorridorSegmentInput[] {
  if (!trip.legs.length) return []

  const legs = trip.legs.map((leg, index) => {
    const coordinates = decodeValhallaShape(leg.shape)
    const cumulative = cumulativeDistances(coordinates)
    return {
      index,
      coordinates,
      cumulative,
      length: cumulative[cumulative.length - 1] ?? 0,
    }
  })

  const total = legs.reduce((sum, leg) => sum + leg.length, 0)
  if (total <= 0) return []

  const clampedProgress = Number.isFinite(progress)
    ? clamp(progress, 0, 1)
    : 0
  if (clampedProgress >= 1) return []

  let startDistance = clampedProgress * total
  const segments: CorridorSegmentInput[] = []

  let legStartDistance = 0
  for (const leg of legs) {
    const legEndDistance = legStartDistance + leg.length
    if (legEndDistance <= startDistance) {
      legStartDistance = legEndDistance
      continue
    }

    const keepFrom = Math.max(0, startDistance - legStartDistance)
    const keepTo = leg.length
    const edges = (edgesByLeg[leg.index] ?? [])
      .filter((edge) => {
        const begin = edge.begin_shape_index
        const end = edge.end_shape_index
        return (
          typeof begin === 'number' &&
          typeof end === 'number' &&
          Number.isFinite(begin) &&
          Number.isFinite(end) &&
          end > begin
        )
      })
      .slice()
      .sort(
        (left, right) =>
          (left.begin_shape_index ?? 0) - (right.begin_shape_index ?? 0),
      )

    let added = false
    for (const edge of edges) {
      const begin = clamp(
        Math.trunc(edge.begin_shape_index ?? 0),
        0,
        leg.coordinates.length - 1,
      )
      const end = clamp(
        Math.trunc(edge.end_shape_index ?? begin),
        begin,
        leg.coordinates.length - 1,
      )
      if (end <= begin) continue

      const edgeFrom = leg.cumulative[begin]
      const edgeTo = leg.cumulative[end]
      const from = Math.max(edgeFrom, keepFrom)
      const to = Math.min(edgeTo, keepTo)
      if (to - from <= 0.5) continue

      const coordinates = subPolyline(leg.coordinates, leg.cumulative, from, to)
      if (coordinates.length < 2) continue

      segments.push({
        coordinates,
        lanes: parseLaneCount(edge.lanes),
        roadClass: edge.road_class ?? null,
        bridge: Boolean(edge.bridge),
        tunnel: Boolean(edge.tunnel),
        startDistance: legStartDistance + from,
      })
      added = true
    }

    if (!added) {
      const coordinates = subPolyline(
        leg.coordinates,
        leg.cumulative,
        keepFrom,
        keepTo,
      )
      if (coordinates.length >= 2) {
        segments.push({
          coordinates,
          lanes: null,
          roadClass: null,
          startDistance: legStartDistance + keepFrom,
        })
      }
    }

    startDistance = 0
    legStartDistance = legEndDistance
  }

  return segments
}

function toLocal(point: LngLat, reference: Reference): XY {
  return {
    x: (point[0] - reference.lng) * reference.metersPerLng,
    y: (point[1] - reference.lat) * METERS_PER_DEGREE_LAT,
  }
}

function toLngLat(point: XY, reference: Reference): LngLat {
  return [
    reference.lng + point.x / reference.metersPerLng,
    reference.lat + point.y / METERS_PER_DEGREE_LAT,
  ]
}

function resampleLocal(points: XY[], maxSegment: number): XY[] {
  if (points.length < 2) return points

  const resampled: XY[] = [points[0]]
  for (let index = 0; index < points.length - 1; index += 1) {
    const a = points[index]
    const b = points[index + 1]
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    const steps = Math.max(1, Math.ceil(length / maxSegment))

    for (let step = 1; step <= steps; step += 1) {
      const t = step / steps
      resampled.push({
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
      })
    }
  }

  return resampled
}

function roundCorners(points: XY[], radius: number): XY[] {
  if (points.length < 3 || radius <= 0) return points

  const rounded: XY[] = [points[0]]
  for (let index = 1; index < points.length - 1; index += 1) {
    const previous = points[index - 1]
    const current = points[index]
    const next = points[index + 1]
    const toPrevious = {
      x: previous.x - current.x,
      y: previous.y - current.y,
    }
    const toNext = { x: next.x - current.x, y: next.y - current.y }
    const lengthPrevious = Math.hypot(toPrevious.x, toPrevious.y)
    const lengthNext = Math.hypot(toNext.x, toNext.y)

    if (lengthPrevious <= 1e-6 || lengthNext <= 1e-6) {
      rounded.push(current)
      continue
    }

    const cosine =
      (toPrevious.x * toNext.x + toPrevious.y * toNext.y) /
      (lengthPrevious * lengthNext)
    if (cosine > 0.94) {
      rounded.push(current)
      continue
    }

    const cut = Math.min(radius, lengthPrevious / 2, lengthNext / 2)
    const start = {
      x: current.x + (toPrevious.x / lengthPrevious) * cut,
      y: current.y + (toPrevious.y / lengthPrevious) * cut,
    }
    const end = {
      x: current.x + (toNext.x / lengthNext) * cut,
      y: current.y + (toNext.y / lengthNext) * cut,
    }

    for (let step = 0; step <= 3; step += 1) {
      const t = step / 3
      const a = (1 - t) * (1 - t)
      const b = 2 * (1 - t) * t
      const c = t * t
      rounded.push({
        x: a * start.x + b * current.x + c * end.x,
        y: a * start.y + b * current.y + c * end.y,
      })
    }
  }

  rounded.push(points[points.length - 1])
  return rounded
}

function localCumulative(points: XY[]): number[] {
  const cumulative: number[] = [0]
  for (let index = 1; index < points.length; index += 1) {
    cumulative.push(
      cumulative[index - 1] +
        Math.hypot(
          points[index].x - points[index - 1].x,
          points[index].y - points[index - 1].y,
        ),
    )
  }
  return cumulative
}

function pointAtLocalDistance(
  points: XY[],
  cumulative: number[],
  distance: number,
): { point: XY; tangent: XY } | null {
  const total = cumulative[cumulative.length - 1] ?? 0
  if (points.length < 2 || distance < 0 || distance > total) return null

  for (let index = 0; index < points.length - 1; index += 1) {
    const from = cumulative[index]
    const to = cumulative[index + 1]
    if (distance <= to) {
      const span = to - from
      const t = span > 0 ? clamp((distance - from) / span, 0, 1) : 0
      const a = points[index]
      const b = points[index + 1]
      const length = Math.hypot(b.x - a.x, b.y - a.y) || 1
      return {
        point: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t },
        tangent: { x: (b.x - a.x) / length, y: (b.y - a.y) / length },
      }
    }
  }

  return null
}

function segmentNormal(a: XY, b: XY): XY {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const length = Math.hypot(dx, dy)
  if (length <= 1e-6) return { x: -1, y: 0 }
  // Normal izquierda en coordenadas locales (x este, y norte).
  return { x: -dy / length, y: dx / length }
}

function offsetLocal(points: XY[], offset: number): XY[] {
  if (offset === 0) return points.map((point) => ({ ...point }))

  const normals: XY[] = []
  for (let index = 0; index < points.length - 1; index += 1) {
    normals.push(segmentNormal(points[index], points[index + 1]))
  }

  return points.map((point, index) => {
    const previous = normals[Math.max(0, index - 1)]
    const next = normals[Math.min(normals.length - 1, index)]
    let mx = previous.x + next.x
    let my = previous.y + next.y
    const length = Math.hypot(mx, my)
    if (length <= 1e-6) {
      mx = next.x
      my = next.y
    } else {
      mx /= length
      my /= length
    }

    const dot = mx * next.x + my * next.y
    const rawMiter = offset / Math.max(0.35, Math.abs(dot))
    const cappedMiter =
      Math.sign(rawMiter) * Math.min(Math.abs(rawMiter), Math.abs(offset) * 1.6)

    return {
      x: point.x + mx * cappedMiter,
      y: point.y + my * cappedMiter,
    }
  })
}

function deckRectangle(
  a: XY,
  b: XY,
  halfWidth: number,
  reference: Reference,
): CorridorPolygonFeature | null {
  const length = Math.hypot(b.x - a.x, b.y - a.y)
  if (length <= 0.05 || halfWidth <= 0) return null

  const normal = segmentNormal(a, b)
  const leftA = {
    x: a.x + normal.x * halfWidth,
    y: a.y + normal.y * halfWidth,
  }
  const rightA = {
    x: a.x - normal.x * halfWidth,
    y: a.y - normal.y * halfWidth,
  }
  const leftB = {
    x: b.x + normal.x * halfWidth,
    y: b.y + normal.y * halfWidth,
  }
  const rightB = {
    x: b.x - normal.x * halfWidth,
    y: b.y - normal.y * halfWidth,
  }

  const ring = [leftA, leftB, rightB, rightA].map((point) =>
    toLngLat(point, reference),
  )
  ring.push(ring[0])

  return {
    type: 'Feature',
    geometry: { type: 'Polygon', coordinates: [ring] },
    properties: {},
  }
}

function deckDisc(
  center: XY,
  radius: number,
  reference: Reference,
  sides = 16,
): CorridorPolygonFeature {
  const ring: LngLat[] = []
  for (let index = 0; index < sides; index += 1) {
    const angle = (index / sides) * Math.PI * 2
    ring.push(
      toLngLat(
        {
          x: center.x + Math.cos(angle) * radius,
          y: center.y + Math.sin(angle) * radius,
        },
        reference,
      ),
    )
  }
  ring.push(ring[0])

  return {
    type: 'Feature',
    geometry: { type: 'Polygon', coordinates: [ring] },
    properties: {},
  }
}

function lineFeature(
  points: XY[],
  reference: Reference,
  kind: CorridorMarkingKind,
): CorridorMarkingFeature | null {
  if (points.length < 2) return null
  return {
    type: 'Feature',
    geometry: {
      type: 'LineString',
      coordinates: points.map((point) => toLngLat(point, reference)),
    },
    properties: { kind },
  }
}

/** Evita que un árbol caiga sobre cualquier brazo de la calzada. */
function isClearOfRoad(point: LngLat, roads: RoadLine[], margin: number) {
  const target = { lng: point[0], lat: point[1] }

  for (const road of roads) {
    const coordinates = road.coordinates
    for (let index = 0; index < coordinates.length - 1; index += 1) {
      const projection = projectOnSegment(
        target,
        { lng: coordinates[index][0], lat: coordinates[index][1] },
        { lng: coordinates[index + 1][0], lat: coordinates[index + 1][1] },
      )
      if (projection.distance < road.halfWidth + margin) return false
    }
  }

  return true
}

function hash01(value: number): number {
  const raw = Math.sin(value * 127.1 + 311.7) * 43758.5453
  return raw - Math.floor(raw)
}

function treePolygonFeature(
  center: XY,
  radius: number,
  sides: number,
  reference: Reference,
  kind: 'canopy' | 'trunk',
  base: number,
  height: number,
  shade?: number,
): CorridorTreeFeature {
  const ring: LngLat[] = []
  for (let index = 0; index < sides; index += 1) {
    const angle = (index / sides) * Math.PI * 2
    ring.push(
      toLngLat(
        {
          x: center.x + Math.cos(angle) * radius,
          y: center.y + Math.sin(angle) * radius,
        },
        reference,
      ),
    )
  }
  ring.push(ring[0])

  return {
    type: 'Feature',
    geometry: { type: 'Polygon', coordinates: [ring] },
    properties: {
      kind,
      base,
      height,
      ...(shade === undefined ? {} : { shade }),
    },
  }
}

function appendTreesForSegment(
  segment: NormalizedSegment,
  local: XY[],
  halfDeckWidth: number,
  reference: Reference,
  features: CorridorTreeFeature[],
  config: Required<RouteCorridorOptions>,
  roads: RoadLine[],
) {
  if (segment.tunnel || segment.bridge) return

  const spacing = Math.max(12, config.treeSpacingMeters)
  const offsetBase = Math.max(0.5, config.treeOffsetMeters)
  const cumulative = localCumulative(local)
  const total = cumulative[cumulative.length - 1] ?? 0
  const startAbsolute = segment.startDistance
  const firstIndex = Math.ceil((startAbsolute + 0.01) / spacing)

  for (
    let markIndex = firstIndex;
    markIndex * spacing <= startAbsolute + total;
    markIndex += 1
  ) {
    if (features.length >= 520) break

    const localDistance = markIndex * spacing - startAbsolute
    const sample = pointAtLocalDistance(local, cumulative, localDistance)
    if (!sample) continue

    const normal = { x: -sample.tangent.y, y: sample.tangent.x }
    for (const side of [-1, 1]) {
      const seed = markIndex * 2.13 + (side > 0 ? 7.7 : 3.1)
      const offsetJitter = (hash01(seed) - 0.5) * 0.9
      const offset = side * (halfDeckWidth + offsetBase + offsetJitter)
      const center: XY = {
        x: sample.point.x + normal.x * offset,
        y: sample.point.y + normal.y * offset,
      }
      const canopyRadius = 1.35 + hash01(seed * 1.7 + 5.2) * 0.7
      const canopyBase = 2.1 + hash01(seed * 2.3 + 9.4) * 0.35
      const canopyHeight = canopyBase + 2.9 + hash01(seed * 3.1) * 0.9

      // En los giros un árbol puede caer sobre otro brazo de la calzada.
      if (!isClearOfRoad(toLngLat(center, reference), roads, 0.8)) continue

      features.push(
        treePolygonFeature(
          center,
          canopyRadius,
          7,
          reference,
          'canopy',
          canopyBase,
          canopyHeight,
          hash01(seed * 5.3 + 1.9) > 0.5 ? 1 : 0,
        ),
        treePolygonFeature(
          center,
          Math.max(0.2, canopyRadius * 0.16),
          6,
          reference,
          'trunk',
          0,
          2.3,
        ),
      )
    }
  }
}

/**
 * Convierte la ruta restante en una calzada 3D: losa, marcas viales y cinta
 * de ruta como superficies extruidas, para que nada quede enterrado ni
 * oculto bajo el relieve. Los carriles varían según OSM/Valhalla.
 */
export function buildRouteCorridor(
  segments: CorridorSegmentInput[],
  options: RouteCorridorOptions = {},
): RouteCorridor {
  const config: Required<RouteCorridorOptions> = { ...DEFAULTS, ...options }
  const roadWidth = Math.max(3, config.roadWidthMeters)
  const halfRoadWidth = roadWidth / 2
  const normalized = clipSegmentsToBudget(
    normalizeSegments(segments),
    config.maxDistanceMeters,
  )

  const deckFeatures: CorridorPolygonFeature[] = []
  const markingFeatures: CorridorMarkingFeature[] = []
  const treeFeatures: CorridorTreeFeature[] = []

  const roads: RoadLine[] = normalized.map((segment) => ({
    coordinates: segment.coordinates,
    halfWidth: halfRoadWidth,
  }))

  for (const segment of normalized) {
    const shape = segment.coordinates
    const halfDeckWidth = halfRoadWidth

    const reference: Reference = {
      lng: shape[0][0],
      lat: shape[0][1],
      metersPerLng:
        METERS_PER_DEGREE_LAT *
        Math.max(0.1, Math.cos((shape[0][1] * Math.PI) / 180)),
    }
    const local = roundCorners(
      resampleLocal(
        shape.map((point) => toLocal(point, reference)),
        config.maxSegmentMeters,
      ),
      config.cornerRadiusMeters,
    )
    if (local.length < 2) continue

    const edgeInset = Math.min(0.3, halfDeckWidth * 0.18)
    const leftEdge = offsetLocal(local, halfDeckWidth - edgeInset)
    const rightEdge = offsetLocal(local, -halfDeckWidth + edgeInset)

    // Calzada plana y robusta: rectángulos por tramo + discos en las uniones.
    for (let index = 0; index < local.length - 1; index += 1) {
      const rectangle = deckRectangle(
        local[index],
        local[index + 1],
        halfDeckWidth,
        reference,
      )
      if (rectangle) deckFeatures.push(rectangle)
    }
    for (const point of local) {
      deckFeatures.push(deckDisc(point, halfDeckWidth, reference))
    }

    const leftEdgeFeature = lineFeature(leftEdge, reference, 'edge')
    if (leftEdgeFeature) markingFeatures.push(leftEdgeFeature)
    const rightEdgeFeature = lineFeature(rightEdge, reference, 'edge')
    if (rightEdgeFeature) markingFeatures.push(rightEdgeFeature)

    appendTreesForSegment(
      segment,
      local,
      halfDeckWidth,
      reference,
      treeFeatures,
      config,
      roads,
    )
  }

  return {
    deck: { type: 'FeatureCollection', features: deckFeatures },
    markings: { type: 'FeatureCollection', features: markingFeatures },
    trees: { type: 'FeatureCollection', features: treeFeatures },
  }
}
