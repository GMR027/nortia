import { ShapeUtils, Vector2 } from 'three'
import type { Bounds2D, LocalPoint } from './types'

export type MeshData = {
  /** Coordenadas xyz no indexadas, listas para BufferGeometry. */
  positions: number[]
  /** UV opcional, mismo número de vértices que positions. */
  uvs?: number[]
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
  const hasUvs =
    meshes.length > 0 &&
    meshes.every((mesh) => !mesh.positions.length || Boolean(mesh.uvs))
  if (!hasUvs) return { positions }
  const uvs: number[] = []
  for (const mesh of meshes) {
    if (mesh.uvs) for (const value of mesh.uvs) uvs.push(value)
  }
  return { positions, uvs }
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

type QuadVertex = {
  point: LocalPoint
  y: number
  u: number
  v: number
}

function pushUvQuad(
  positions: number[],
  uvs: number[],
  a: QuadVertex,
  b: QuadVertex,
  c: QuadVertex,
  d: QuadVertex,
) {
  const push = (vertex: QuadVertex) => {
    positions.push(vertex.point.x, vertex.y, -vertex.point.y)
    uvs.push(vertex.u, vertex.v)
  }
  push(a)
  push(b)
  push(c)
  push(a)
  push(c)
  push(d)
}

function pushWorldQuad(
  target: number[],
  a: [number, number, number],
  b: [number, number, number],
  c: [number, number, number],
  d: [number, number, number],
) {
  target.push(...a, ...b, ...c, ...a, ...c, ...d)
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

/** Subdivide segmentos largos para que las cintas sigan el terreno. */
export function densifyPolyline(
  input: LocalPoint[],
  maxSegmentLength: number,
): LocalPoint[] {
  const points = removeDuplicatePoints(input)
  if (points.length < 2 || maxSegmentLength <= 0) return points
  const result: LocalPoint[] = [points[0]]
  for (let index = 0; index < points.length - 1; index += 1) {
    const a = points[index]
    const b = points[index + 1]
    const length = pointDistance(a, b)
    const steps = Math.max(1, Math.ceil(length / maxSegmentLength))
    for (let step = 1; step <= steps; step += 1) {
      const t = step / steps
      result.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
    }
  }
  return result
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

export function polylineLength(points: LocalPoint[]): number {
  let total = 0
  for (let index = 0; index < points.length - 1; index += 1) {
    total += pointDistance(points[index], points[index + 1])
  }
  return total
}

export type RibbonHeightAt = (
  point: LocalPoint,
  along: number,
  total: number,
) => number

/**
 * Cinta que sigue una función de altura (terreno, perfil de puente, etc.).
 * Genera UVs métricos para texturas repetidas y paredes laterales con
 * espesor variable. Es la base de vialidades, rutas y tableros.
 */
export function buildDrapedRibbonMeshData(
  input: LocalPoint[],
  options: {
    halfWidth: number
    heightAt: RibbonHeightAt
    thickness:
      | number
      | ((point: LocalPoint, along: number, total: number) => number)
    bottomAt?: RibbonHeightAt
    closed?: boolean
    uvScale?: number
    sideUvScale?: number
  },
): RibbonMesh {
  const points = removeDuplicatePoints(input)
  const isClosed = options.closed ?? isClosedPolyline(points)
  if (points.length < 2) return { top: emptyMeshData(), sides: emptyMeshData() }

  const { left, right } = offsetPolyline(points, options.halfWidth, isClosed)
  const count = points.length
  const alongCenter: number[] = [0]
  for (let index = 1; index < count; index += 1) {
    alongCenter.push(
      alongCenter[index - 1] + pointDistance(points[index - 1], points[index]),
    )
  }
  const total = alongCenter[count - 1] ?? 0
  const topPositions: number[] = []
  const topUvs: number[] = []
  const sidePositions: number[] = []
  const sideUvs: number[] = []
  const uvScale = options.uvScale ?? 5
  const sideUvScale = options.sideUvScale ?? 3
  const thicknessAt = (point: LocalPoint, along: number) =>
    typeof options.thickness === 'number'
      ? options.thickness
      : options.thickness(point, along, total)
  const topLeft = new Array<number>(left.length)
  const topRight = new Array<number>(right.length)
  const alongAtVertex = new Array<number>(left.length)
  const localAlong = (index: number) => {
    if (!isClosed) return alongCenter[Math.min(index, count - 1)]
    if (index >= count) return total
    return alongCenter[index]
  }
  for (let index = 0; index < left.length; index += 1) {
    const along = localAlong(index)
    alongAtVertex[index] = along
    topLeft[index] = options.heightAt(left[index], along, total)
    topRight[index] = options.heightAt(right[index], along, total)
  }

  const segmentCount = left.length - 1
  for (let index = 0; index < segmentCount; index += 1) {
    const along0 = alongAtVertex[index]
    const along1 = alongAtVertex[index + 1]
    const width = options.halfWidth * 2
    pushUvQuad(
      topPositions,
      topUvs,
      { point: left[index], y: topLeft[index], u: 0, v: along0 / uvScale },
      {
        point: right[index],
        y: topRight[index],
        u: width / uvScale,
        v: along0 / uvScale,
      },
      {
        point: right[index + 1],
        y: topRight[index + 1],
        u: width / uvScale,
        v: along1 / uvScale,
      },
      { point: left[index + 1], y: topLeft[index + 1], u: 0, v: along1 / uvScale },
    )

    const bottomAt = (
      point: LocalPoint,
      along: number,
      topY: number,
    ): number =>
      options.bottomAt
        ? options.bottomAt(point, along, total)
        : topY - thicknessAt(point, along)

    const pushSide = (
      a: LocalPoint,
      b: LocalPoint,
      topA: number,
      topB: number,
      alongA: number,
      alongB: number,
    ) => {
      const bottomA = bottomAt(a, alongA, topA)
      const bottomB = bottomAt(b, alongB, topB)
      pushUvQuad(
        sidePositions,
        sideUvs,
        {
          point: a,
          y: bottomA,
          u: alongA / sideUvScale,
          v: 0,
        },
        {
          point: b,
          y: bottomB,
          u: alongB / sideUvScale,
          v: 0,
        },
        {
          point: b,
          y: topB,
          u: alongB / sideUvScale,
          v: (topB - bottomB) / sideUvScale,
        },
        {
          point: a,
          y: topA,
          u: alongA / sideUvScale,
          v: (topA - bottomA) / sideUvScale,
        },
      )
    }

    pushSide(
      left[index],
      left[index + 1],
      topLeft[index],
      topLeft[index + 1],
      along0,
      along1,
    )
    pushSide(
      right[index + 1],
      right[index],
      topRight[index + 1],
      topRight[index],
      along1,
      along0,
    )
  }

  if (!isClosed) {
    const lastIndex = left.length - 1
    const pushCap = (
      a: LocalPoint,
      b: LocalPoint,
      topA: number,
      topB: number,
      along: number,
    ) => {
      const bottomA = options.bottomAt
        ? options.bottomAt(a, along, total)
        : topA - thicknessAt(a, along)
      const bottomB = options.bottomAt
        ? options.bottomAt(b, along, total)
        : topB - thicknessAt(b, along)
      pushWorldQuad(
        sidePositions,
        world(a, bottomA),
        world(b, bottomB),
        world(b, topB),
        world(a, topA),
      )
      // UVs de tapas someras (no críticas para textura).
      sideUvs.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1)
    }
    pushCap(left[0], right[0], topLeft[0], topRight[0], 0)
    pushCap(
      right[lastIndex],
      left[lastIndex],
      topRight[lastIndex],
      topLeft[lastIndex],
      total,
    )
  }

  return {
    top: { positions: topPositions, uvs: topUvs },
    sides: { positions: sidePositions, uvs: sideUvs },
  }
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

export function pointInRing(point: LocalPoint, ring: LocalPoint[]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const a = ring[i]
    const b = ring[j]
    if (!a || !b) continue
    const intersects =
      a.y > point.y !== b.y > point.y &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y || 1e-9) + a.x
    if (intersects) inside = !inside
  }
  return inside
}

export function pointInRings(point: LocalPoint, rings: LocalPoint[][]): boolean {
  if (rings.length === 0 || !pointInRing(point, rings[0])) return false
  for (let index = 1; index < rings.length; index += 1) {
    if (pointInRing(point, rings[index])) return false
  }
  return true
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
  const uvs: number[] = []
  const uvScale = 8
  for (let index = 0; index < positions.length; index += 3) {
    uvs.push(positions[index] / uvScale, positions[index + 2] / uvScale)
  }
  return { positions, uvs }
}

export function buildExtrudedPolygonMeshData(
  rings: LocalPoint[][],
  baseY: number,
  height: number,
): RibbonMesh {
  const top = buildFlatPolygonMeshData(rings, baseY + height)
  const sides: number[] = []
  const sideUvs: number[] = []
  const topY = baseY + height
  const uScale = 6
  const vScale = 3
  for (const ring of rings) {
    if (ring.length < 2) continue
    let running = 0
    for (let index = 0; index < ring.length; index += 1) {
      const a = ring[index]
      const b = ring[(index + 1) % ring.length]
      const length = pointDistance(a, b)
      if (length < 0.01) continue
      const uv = [
        { point: a, y: baseY, u: running / uScale, v: 0 },
        { point: b, y: baseY, u: (running + length) / uScale, v: 0 },
        {
          point: b,
          y: topY,
          u: (running + length) / uScale,
          v: height / vScale,
        },
        { point: a, y: topY, u: running / uScale, v: height / vScale },
      ] as const
      pushUvQuad(sides, sideUvs, uv[0], uv[1], uv[2], uv[3])
      running += length
    }
  }
  return {
    top,
    sides: { positions: sides, uvs: sideUvs },
  }
}

/** Genera cuerdas discontinuas a lo largo de una polilínea. */
export type MarkingHeight = number | ((point: LocalPoint) => number)

export function dashedPolylineQuads(
  points: LocalPoint[],
  options: {
    offset?: number
    dashLength: number
    gapLength: number
    halfWidth: number
    height: MarkingHeight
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
      const p1 = { x: a.x + nx, y: a.y + ny }
      const p2 = { x: a.x - nx, y: a.y - ny }
      const p3 = { x: b.x - nx, y: b.y - ny }
      const p4 = { x: b.x + nx, y: b.y + ny }
      if (typeof options.height === 'function') {
        pushWorldQuad(
          positions,
          world(p1, options.height(p1)),
          world(p2, options.height(p2)),
          world(p3, options.height(p3)),
          world(p4, options.height(p4)),
        )
      } else {
        pushQuad(positions, p1, p2, p3, p4, options.height)
      }
    }
  }
  return { positions }
}

/** Línea continua (borde de calzada, carril, riel) con altura opcional. */
export function solidPolylineQuads(
  points: LocalPoint[],
  options: {
    offset?: number
    halfWidth: number
    height: MarkingHeight
    closed?: boolean
  },
): MeshData {
  const closed = options.closed ?? isClosedPolyline(points)
  const offset = options.offset ?? 0
  let line = removeDuplicatePoints(points)
  if (offset !== 0) {
    const shifted = offsetPolyline(line, Math.abs(offset), closed)
    line = offset >= 0 ? shifted.left : shifted.right
  } else if (closed && line.length > 1) {
    line = [...line, line[0]]
  }
  if (line.length < 2) return emptyMeshData()
  const positions: number[] = []
  const yAt = (point: LocalPoint): number =>
    typeof options.height === 'function'
      ? options.height(point)
      : options.height
  for (let index = 0; index < line.length - 1; index += 1) {
    const a = line[index]
    const b = line[index + 1]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const length = Math.hypot(dx, dy)
    if (length < 0.01) continue
    const nx = (-dy / length) * options.halfWidth
    const ny = (dx / length) * options.halfWidth
    const p1 = { x: a.x + nx, y: a.y + ny }
    const p2 = { x: a.x - nx, y: a.y - ny }
    const p3 = { x: b.x - nx, y: b.y - ny }
    const p4 = { x: b.x + nx, y: b.y + ny }
    pushWorldQuad(
      positions,
      world(p1, yAt(p1)),
      world(p2, yAt(p2)),
      world(p3, yAt(p3)),
      world(p4, yAt(p4)),
    )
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
