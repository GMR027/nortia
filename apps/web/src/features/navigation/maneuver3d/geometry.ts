import { ShapeUtils, Vector2 } from 'three'
import type { Bounds2D, LocalPoint } from './types'

export type MeshData = {
  /** Coordenadas xyz no indexadas, listas para BufferGeometry. */
  positions: number[]
}

const EPSILON = 1e-4

export function emptyMeshData(): MeshData {
  return { positions: [] }
}

export function mergeMeshData(...meshes: MeshData[]): MeshData {
  const positions: number[] = []
  for (const mesh of meshes) {
    for (const value of mesh.positions) positions.push(value)
  }
  return { positions }
}

export function triangleCount(mesh: MeshData): number {
  return Math.floor(mesh.positions.length / 9)
}

function world(local: LocalPoint, height: number): [number, number, number] {
  return [local.x, height, -local.y]
}

function pushTriangle(
  target: number[],
  a: LocalPoint,
  b: LocalPoint,
  c: LocalPoint,
  height: number,
) {
  const pa = world(a, height)
  const pb = world(b, height)
  const pc = world(c, height)
  target.push(...pa, ...pb, ...pc)
}

function pushQuad(
  target: number[],
  a: LocalPoint,
  b: LocalPoint,
  c: LocalPoint,
  d: LocalPoint,
  height: number,
) {
  pushTriangle(target, a, b, c, height)
  pushTriangle(target, a, c, d, height)
}

function pushWallQuad(
  target: number[],
  a: LocalPoint,
  b: LocalPoint,
  bottomY: number,
  topY: number,
) {
  const aTop = world(a, topY)
  const bTop = world(b, topY)
  const aBottom = world(a, bottomY)
  const bBottom = world(b, bottomY)
  // Dos triángulos con winding consistente hacia afuera; el material es
  // DoubleSide, así que también funciona si el anillo viene invertido.
  target.push(...aBottom, ...bBottom, ...bTop)
  target.push(...aBottom, ...bTop, ...aTop)
}

export function pointDistance(a: LocalPoint, b: LocalPoint): number {
  return Math.hypot(b.x - a.x, b.y - a.y)
}

export function removeDuplicatePoints(
  points: LocalPoint[],
  epsilon = 0.02,
): LocalPoint[] {
  const result: LocalPoint[] = []
  for (const point of points) {
    const previous = result[result.length - 1]
    if (!previous || pointDistance(previous, point) > epsilon) {
      result.push(point)
    }
  }
  return result
}

export function isClosedPolyline(points: LocalPoint[]): boolean {
  if (points.length < 4) return false
  return pointDistance(points[0], points[points.length - 1]) < 0.5
}

/** Suaviza una polilínea con Chaikin. Conserva los extremos si es abierta. */
export function smoothPolyline(
  input: LocalPoint[],
  iterations = 2,
  closed = false,
): LocalPoint[] {
  let points = removeDuplicatePoints(input)
  const shouldClose = closed || isClosedPolyline(points)

  if (shouldClose && points.length > 1) {
    const first = points[0]
    const last = points[points.length - 1]
    if (pointDistance(first, last) <= 0.5) points = points.slice(0, -1)
  }

  if (points.length < 3) {
    return shouldClose && points.length > 0 ? [...points, points[0]] : points
  }

  for (let iteration = 0; iteration < iterations; iteration += 1) {
    const next: LocalPoint[] = []
    if (shouldClose) {
      const count = points.length
      for (let index = 0; index < count; index += 1) {
        const a = points[index]
        const b = points[(index + 1) % count]
        next.push(
          { x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 },
          { x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 },
        )
      }
      points = next
    } else {
      next.push(points[0])
      for (let index = 0; index < points.length - 1; index += 1) {
        const a = points[index]
        const b = points[index + 1]
        next.push(
          { x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 },
          { x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 },
        )
      }
      next.push(points[points.length - 1])
      points = next
    }
  }

  return shouldClose ? [...points, points[0]] : points
}

type OffsetResult = {
  left: LocalPoint[]
  right: LocalPoint[]
}

/**
 * Desplaza una polilínea a izquierda y derecha. En las uniones usa inglete
 * limitado para que las curvas cerradas no se pellizquen.
 */
export function offsetPolyline(
  input: LocalPoint[],
  halfWidth: number,
  closed?: boolean,
): OffsetResult {
  let points = removeDuplicatePoints(input)
  const shouldClose = closed ?? isClosedPolyline(points)
  if (shouldClose && points.length > 1) {
    if (pointDistance(points[0], points[points.length - 1]) <= 0.5) {
      points = points.slice(0, -1)
    }
  }
  const count = points.length
  if (count === 0) return { left: [], right: [] }
  if (count === 1) {
    return {
      left: [{ x: points[0].x - halfWidth, y: points[0].y }],
      right: [{ x: points[0].x + halfWidth, y: points[0].y }],
    }
  }

  const segmentNormals: LocalPoint[] = []
  const segmentCount = shouldClose ? count : count - 1
  for (let index = 0; index < segmentCount; index += 1) {
    const a = points[index]
    const b = points[(index + 1) % count]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const length = Math.hypot(dx, dy) || 1
    segmentNormals.push({ x: -dy / length, y: dx / length })
  }

  const left: LocalPoint[] = []
  const right: LocalPoint[] = []
  for (let index = 0; index < count; index += 1) {
    const point = points[index]
    let normal: LocalPoint
    if (shouldClose) {
      const previous = segmentNormals[(index - 1 + segmentCount) % segmentCount]
      const next = segmentNormals[index % segmentCount]
      normal = miterNormal(previous, next)
    } else if (index === 0) {
      normal = segmentNormals[0]
    } else if (index === count - 1) {
      normal = segmentNormals[segmentCount - 1]
    } else {
      normal = miterNormal(segmentNormals[index - 1], segmentNormals[index])
    }
    left.push({
      x: point.x + normal.x * halfWidth,
      y: point.y + normal.y * halfWidth,
    })
    right.push({
      x: point.x - normal.x * halfWidth,
      y: point.y - normal.y * halfWidth,
    })
  }

  if (shouldClose) {
    left.push({ ...left[0] })
    right.push({ ...right[0] })
  }
  return { left, right }
}

function miterNormal(a: LocalPoint, b: LocalPoint): LocalPoint {
  const sumX = a.x + b.x
  const sumY = a.y + b.y
  const length = Math.hypot(sumX, sumY)
  if (length < EPSILON) return { x: a.x, y: a.y }
  const unit = { x: sumX / length, y: sumY / length }
  const dot = Math.max(0.35, unit.x * a.x + unit.y * a.y)
  const scale = Math.min(2.2, 1 / dot)
  return { x: unit.x * scale, y: unit.y * scale }
}

export type RibbonMesh = {
  top: MeshData
  sides: MeshData
}

/** Cinta elevada con techo y paredes laterales (calzada, ruta, puente). */
export function buildRibbonMeshData(
  input: LocalPoint[],
  halfWidth: number,
  topY: number,
  thickness: number,
  closed?: boolean,
): RibbonMesh {
  const points = removeDuplicatePoints(input)
  const isClosed = closed ?? isClosedPolyline(points)
  if (points.length < 2) return { top: emptyMeshData(), sides: emptyMeshData() }

  const { left, right } = offsetPolyline(points, halfWidth, isClosed)
  const top: number[] = []
  const sides: number[] = []
  const bottomY = topY - thickness

  for (let index = 0; index < points.length - 1; index += 1) {
    const l0 = left[index]
    const l1 = left[index + 1]
    const r0 = right[index]
    const r1 = right[index + 1]
    // Techo (orden antihorario visto desde arriba).
    pushQuad(top, l0, r0, r1, l1, topY)
    // Paredes exteriores.
    pushWallQuad(sides, l0, l1, bottomY, topY)
    pushWallQuad(sides, r1, r0, bottomY, topY)
  }

  if (!isClosed) {
    const startLeft = left[0]
    const startRight = right[0]
    const endLeft = left[left.length - 1]
    const endRight = right[right.length - 1]
    pushWallQuad(sides, startLeft, startRight, bottomY, topY)
    pushWallQuad(sides, endRight, endLeft, bottomY, topY)
  }

  return { top: { positions: top }, sides: { positions: sides } }
}

/** Anillo extruido para glorietas: usa la cinta cerrada y la suaviza. */
export function buildClosedRingMeshData(
  center: LocalPoint,
  radius: number,
  halfWidth: number,
  topY: number,
  thickness: number,
  segments = 64,
): RibbonMesh {
  const points: LocalPoint[] = []
  for (let index = 0; index <= segments; index += 1) {
    const angle = (index / segments) * Math.PI * 2
    points.push({
      x: center.x + Math.cos(angle) * radius,
      y: center.y + Math.sin(angle) * radius,
    })
  }
  return buildRibbonMeshData(points, halfWidth, topY, thickness, true)
}

export function polygonArea(ring: LocalPoint[]): number {
  let area = 0
  for (let index = 0; index < ring.length; index += 1) {
    const current = ring[index]
    const next = ring[(index + 1) % ring.length]
    area += current.x * next.y - next.x * current.y
  }
  return area / 2
}

function toVector2(ring: LocalPoint[]) {
  return ring.map((point) => new Vector2(point.x, point.y))
}

export function triangulateRings(rings: LocalPoint[][]): number[][] {
  if (rings.length === 0 || rings[0].length < 3) return []
  const contour = toVector2(rings[0])
  const holes = rings.slice(1).map(toVector2)
  try {
    return ShapeUtils.triangulateShape(contour, holes)
  } catch {
    return []
  }
}

export function buildFlatPolygonMeshData(
  rings: LocalPoint[][],
  height: number,
): MeshData {
  if (rings.length === 0) return emptyMeshData()
  const faces = triangulateRings(rings)
  const all = rings.flat()
  const positions: number[] = []
  for (const face of faces) {
    if (face.length < 3) continue
    const a = all[face[0]]
    const b = all[face[1]]
    const c = all[face[2]]
    if (!a || !b || !c) continue
    pushTriangle(positions, a, b, c, height)
  }
  return { positions }
}

export function buildExtrudedPolygonMeshData(
  rings: LocalPoint[][],
  baseY: number,
  height: number,
): RibbonMesh {
  const top = buildFlatPolygonMeshData(rings, baseY + height)
  const sides: number[] = []
  for (const ring of rings) {
    if (ring.length < 2) continue
    for (let index = 0; index < ring.length; index += 1) {
      const a = ring[index]
      const b = ring[(index + 1) % ring.length]
      if (pointDistance(a, b) < 0.01) continue
      pushWallQuad(sides, a, b, baseY, baseY + height)
    }
  }
  return { top, sides: { positions: sides } }
}

/** Genera cuerdas discontinuas a lo largo de una polilínea. */
export function dashedPolylineQuads(
  points: LocalPoint[],
  options: {
    offset?: number
    dashLength: number
    gapLength: number
    halfWidth: number
    height: number
    closed?: boolean
  },
): MeshData {
  const closed = options.closed ?? isClosedPolyline(points)
  const offset = options.offset ?? 0
  let line = removeDuplicatePoints(points)
  if (offset !== 0) {
    const shifted = offsetPolyline(line, Math.abs(offset), closed)
    line = offset >= 0 ? shifted.left : shifted.right
  }
  if (line.length < 2) return emptyMeshData()

  const period = options.dashLength + options.gapLength
  if (period <= 0) return emptyMeshData()

  const segmentLengths: number[] = []
  let total = 0
  for (let index = 0; index < line.length - 1; index += 1) {
    const length = pointDistance(line[index], line[index + 1])
    segmentLengths.push(length)
    total += length
  }
  if (total <= 0) return emptyMeshData()

  const positions: number[] = []
  const atDistance = (distance: number): LocalPoint => {
    let remaining = Math.max(0, Math.min(total, distance))
    for (let index = 0; index < segmentLengths.length; index += 1) {
      const length = segmentLengths[index]
      if (remaining <= length || index === segmentLengths.length - 1) {
        const a = line[index]
        const b = line[index + 1]
        const fraction = length > 0 ? Math.min(1, remaining / length) : 0
        return {
          x: a.x + (b.x - a.x) * fraction,
          y: a.y + (b.y - a.y) * fraction,
        }
      }
      remaining -= length
    }
    return line[line.length - 1]
  }

  const count = Math.floor(total / period)
  for (let dash = 0; dash < count; dash += 1) {
    const from = dash * period
    const to = Math.min(total, from + options.dashLength)
    const pieces = Math.max(1, Math.ceil((to - from) / 4))
    for (let piece = 0; piece < pieces; piece += 1) {
      const a = atDistance(from + ((to - from) * piece) / pieces)
      const b = atDistance(from + ((to - from) * (piece + 1)) / pieces)
      const dx = b.x - a.x
      const dy = b.y - a.y
      const length = Math.hypot(dx, dy)
      if (length < 0.05) continue
      const nx = (-dy / length) * options.halfWidth
      const ny = (dx / length) * options.halfWidth
      pushQuad(
        positions,
        { x: a.x + nx, y: a.y + ny },
        { x: a.x - nx, y: a.y - ny },
        { x: b.x - nx, y: b.y - ny },
        { x: b.x + nx, y: b.y + ny },
        options.height,
      )
    }
  }
  return { positions }
}

export function boundsOfPoints(points: LocalPoint[]): Bounds2D {
  if (points.length === 0) return { minX: 0, maxX: 0, minY: 0, maxY: 0 }
  let minX = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  for (const point of points) {
    minX = Math.min(minX, point.x)
    maxX = Math.max(maxX, point.x)
    minY = Math.min(minY, point.y)
    maxY = Math.max(maxY, point.y)
  }
  return { minX, maxX, minY, maxY }
}

export function expandBounds(bounds: Bounds2D, margin: number): Bounds2D {
  return {
    minX: bounds.minX - margin,
    maxX: bounds.maxX + margin,
    minY: bounds.minY - margin,
    maxY: bounds.maxY + margin,
  }
}

export function boundsOverlap(a: Bounds2D, b: Bounds2D): boolean {
  return !(
    a.maxX < b.minX ||
    a.minX > b.maxX ||
    a.maxY < b.minY ||
    a.minY > b.maxY
  )
}

function clipSegmentToRect(
  a: LocalPoint,
  b: LocalPoint,
  bounds: Bounds2D,
): [LocalPoint, LocalPoint] | null {
  let t0 = 0
  let t1 = 1
  const dx = b.x - a.x
  const dy = b.y - a.y

  const checks: Array<[number, number]> = [
    [-dx, a.x - bounds.minX],
    [dx, bounds.maxX - a.x],
    [-dy, a.y - bounds.minY],
    [dy, bounds.maxY - a.y],
  ]

  for (const [p, q] of checks) {
    if (Math.abs(p) < EPSILON) {
      if (q < 0) return null
    } else {
      const r = q / p
      if (p < 0) {
        if (r > t1) return null
        if (r > t0) t0 = r
      } else {
        if (r < t0) return null
        if (r < t1) t1 = r
      }
    }
  }

  return [
    { x: a.x + dx * t0, y: a.y + dy * t0 },
    { x: a.x + dx * t1, y: a.y + dy * t1 },
  ]
}

export function clipPolylineToBounds(
  points: LocalPoint[],
  bounds: Bounds2D,
): LocalPoint[][] {
  const result: LocalPoint[][] = []
  let current: LocalPoint[] = []

  for (let index = 0; index < points.length - 1; index += 1) {
    const clipped = clipSegmentToRect(points[index], points[index + 1], bounds)
    if (!clipped) {
      if (current.length >= 2) result.push(current)
      current = []
      continue
    }
    const [start, end] = clipped
    if (current.length === 0) {
      current.push(start, end)
    } else {
      const previous = current[current.length - 1]
      if (pointDistance(previous, start) < 0.05) {
        current.push(end)
      } else {
        if (current.length >= 2) result.push(current)
        current = [start, end]
      }
    }
    if (pointDistance(start, end) < 0.01 && index < points.length - 2) {
      // Segmento degenerado dentro del rectángulo; seguimos.
    }
  }
  if (current.length >= 2) result.push(current)
  return result.filter((line) => line.length >= 2)
}
