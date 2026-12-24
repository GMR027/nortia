import {
  ACESFilmicToneMapping,
  AmbientLight,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Fog,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  NoToneMapping,
  Object3D,
  OrthographicCamera,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
  type Material,
} from 'three'
import { clamp } from '../geo'
import type { ManeuverSceneGeometry } from '../maneuverMap'
import {
  boundsOfPoints,
  buildDrapedRibbonMeshData,
  buildExtrudedPolygonMeshData,
  buildFlatPolygonMeshData,
  buildRibbonMeshData,
  dashedPolylineQuads,
  mergeMeshData,
  offsetPolyline,
  pointDistance,
  pointInRings,
  polygonArea,
  polylineLength,
  solidPolylineQuads,
  type MeshData,
} from './geometry'
import { resolveManeuverPalette, type ManeuverPalette } from './palette'
import {
  prepareManeuverScene,
  ROAD_MARKING_OFFSET,
  ROAD_THICKNESS,
  ROAD_TOP_OFFSET,
  ROUTE_THICKNESS,
  ROUTE_TOP_OFFSET,
  sampleLocalTerrain,
  type PreparedArea,
  type PreparedBuilding,
  type PreparedManeuverScene,
  type PreparedRoad,
} from './scene'
import { createManeuverTextures, type ManeuverTextures } from './textures'
import type {
  Bounds2D,
  LocalPoint,
  ManeuverRouteProjection,
  ManeuverVectorData,
  RenderOptions,
  RenderResult,
  TerrainData,
} from './types'

const BRIDGE_LIFT = 11.0
const BRIDGE_DECK_THICKNESS = 1.05
const BRIDGE_DECK_HALF_WIDTH = 6.4

type WorldPoint = [number, number, number]

type ColoredMesh = {
  positions: number[]
  colors: number[]
  uvs: number[]
}

function createColoredMesh(): ColoredMesh {
  return { positions: [], colors: [], uvs: [] }
}

function appendColored(
  target: ColoredMesh,
  mesh: MeshData,
  color: Color,
): void {
  const vertexCount = Math.floor(mesh.positions.length / 3)
  for (let vertex = 0; vertex < vertexCount; vertex += 1) {
    const p = vertex * 3
    target.positions.push(
      mesh.positions[p],
      mesh.positions[p + 1],
      mesh.positions[p + 2],
    )
    target.colors.push(color.r, color.g, color.b)
    if (mesh.uvs) {
      target.uvs.push(mesh.uvs[vertex * 2] ?? 0, mesh.uvs[vertex * 2 + 1] ?? 0)
    } else {
      target.uvs.push(0, 0)
    }
  }
}

function appendColoredGradientY(
  target: ColoredMesh,
  mesh: MeshData,
  color: Color,
  bottomY: number,
  topY: number,
  minFactor: number,
  maxFactor = 1,
): void {
  const vertexCount = Math.floor(mesh.positions.length / 3)
  const span = Math.max(0.001, topY - bottomY)
  for (let vertex = 0; vertex < vertexCount; vertex += 1) {
    const p = vertex * 3
    const y = mesh.positions[p + 1]
    const t = clamp((y - bottomY) / span, 0, 1)
    const factor = minFactor + (maxFactor - minFactor) * t
    target.positions.push(
      mesh.positions[p],
      mesh.positions[p + 1],
      mesh.positions[p + 2],
    )
    target.colors.push(color.r * factor, color.g * factor, color.b * factor)
    if (mesh.uvs) {
      target.uvs.push(mesh.uvs[vertex * 2] ?? 0, mesh.uvs[vertex * 2 + 1] ?? 0)
    } else {
      target.uvs.push(0, 0)
    }
  }
}

function pushColoredTriangle(
  target: ColoredMesh,
  a: WorldPoint,
  b: WorldPoint,
  c: WorldPoint,
  color: Color,
): void {
  target.positions.push(...a, ...b, ...c)
  for (let index = 0; index < 3; index += 1) {
    target.colors.push(color.r, color.g, color.b)
    target.uvs.push(0, 0)
  }
}

function pushColoredQuad(
  target: ColoredMesh,
  a: WorldPoint,
  b: WorldPoint,
  c: WorldPoint,
  d: WorldPoint,
  color: Color,
): void {
  pushColoredTriangle(target, a, b, c, color)
  pushColoredTriangle(target, a, c, d, color)
}

function world(local: LocalPoint, y: number): WorldPoint {
  return [local.x, y, -local.y]
}

function brighten(color: Color, factor: number): Color {
  return new Color(color.r * factor, color.g * factor, color.b * factor)
}

function shade(base: Color, variation: number, seed: number): Color {
  const factor = 1 + (seed - 0.5) * 2 * variation
  return new Color(base.r * factor, base.g * factor, base.b * factor)
}

function mixColor(a: Color, b: Color, t: number): Color {
  const amount = clamp(t, 0, 1)
  return new Color(
    a.r + (b.r - a.r) * amount,
    a.g + (b.g - a.g) * amount,
    a.b + (b.b - a.b) * amount,
  )
}

const NAMED_COLOURS: Record<string, string> = {
  white: '#f2f0e8',
  black: '#2f3032',
  gray: '#9a9a98',
  grey: '#9a9a98',
  silver: '#bfc1c2',
  red: '#a94a3b',
  brown: '#8b6a4e',
  beige: '#d8cbb0',
  cream: '#e5dcc4',
  tan: '#c8b596',
  yellow: '#d8c46a',
  orange: '#c27a48',
  green: '#5f8a5a',
  blue: '#4d7194',
  pink: '#d3a0a0',
  maroon: '#7b3f3f',
  darkgrey: '#6b6d70',
  darkgray: '#6b6d70',
  lightgrey: '#c8c8c5',
  lightgray: '#c8c8c5',
}

function parseCssColour(value: string | null | undefined): Color | null {
  if (!value) return null
  const trimmed = value.trim().toLowerCase()
  const named = NAMED_COLOURS[trimmed]
  const normalized = named ?? trimmed
  const hex = normalized.startsWith('#') ? normalized.slice(1) : null
  if (!hex) return null
  if (!/^[0-9a-f]{3}$|^[0-9a-f]{6}$/.test(hex)) return null
  return new Color(normalized)
}

function hash2(x: number, y: number, seed = 0): number {
  const value = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453
  return value - Math.floor(value)
}

function valueNoise(x: number, y: number, seed = 0): number {
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const tx = x - x0
  const ty = y - y0
  const sx = tx * tx * (3 - 2 * tx)
  const sy = ty * ty * (3 - 2 * ty)
  const a = hash2(x0, y0, seed)
  const b = hash2(x0 + 1, y0, seed)
  const c = hash2(x0, y0 + 1, seed)
  const d = hash2(x0 + 1, y0 + 1, seed)
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy
}

function toBufferGeometry(mesh: MeshData): BufferGeometry {
  const geometry = new BufferGeometry()
  geometry.setAttribute(
    'position',
    new BufferAttribute(new Float32Array(mesh.positions), 3),
  )
  if (mesh.uvs && mesh.uvs.length === (mesh.positions.length / 3) * 2) {
    geometry.setAttribute('uv', new BufferAttribute(new Float32Array(mesh.uvs), 2))
  }
  geometry.computeVertexNormals()
  return geometry
}

function toColoredBufferGeometry(data: ColoredMesh): BufferGeometry {
  const geometry = new BufferGeometry()
  geometry.setAttribute(
    'position',
    new BufferAttribute(new Float32Array(data.positions), 3),
  )
  geometry.setAttribute(
    'color',
    new BufferAttribute(new Float32Array(data.colors), 3),
  )
  geometry.setAttribute(
    'uv',
    new BufferAttribute(new Float32Array(data.uvs), 2),
  )
  geometry.computeVertexNormals()
  return geometry
}

// ── Cajas orientadas (vehículos, mobiliario, pilas, señales) ──────────────

function appendOrientedBox(
  target: ColoredMesh,
  center: LocalPoint,
  widthAxis: LocalPoint,
  lengthAxis: LocalPoint,
  halfWidth: number,
  halfLength: number,
  yBase: number,
  yTop: number,
  topColor: Color,
  sideColor: Color,
  sideColorAlt?: Color,
): void {
  const corner = (sw: number, sl: number, y: number): WorldPoint => {
    const lx =
      center.x + widthAxis.x * halfWidth * sw + lengthAxis.x * halfLength * sl
    const ly =
      center.y + widthAxis.y * halfWidth * sw + lengthAxis.y * halfLength * sl
    return [lx, y, -ly]
  }
  const aB = corner(-1, -1, yBase)
  const bB = corner(1, -1, yBase)
  const cB = corner(1, 1, yBase)
  const dB = corner(-1, 1, yBase)
  const aT = corner(-1, -1, yTop)
  const bT = corner(1, -1, yTop)
  const cT = corner(1, 1, yTop)
  const dT = corner(-1, 1, yTop)
  pushColoredQuad(target, aT, bT, cT, dT, topColor)
  const alt = sideColorAlt ?? sideColor
  pushColoredQuad(target, aB, bB, bT, aT, sideColor)
  pushColoredQuad(target, bB, cB, cT, bT, alt)
  pushColoredQuad(target, cB, dB, dT, cT, brighten(sideColor, 0.9))
  pushColoredQuad(target, dB, aB, aT, dT, alt)
}

// ── Muestreo de polilíneas ────────────────────────────────────────────────

type PolylineSample = {
  point: LocalPoint
  tangent: LocalPoint
  along: number
}

function cumulativeDistances(points: LocalPoint[]): number[] {
  const cumulative = [0]
  for (let index = 1; index < points.length; index += 1) {
    cumulative.push(
      cumulative[index - 1] + pointDistance(points[index - 1], points[index]),
    )
  }
  return cumulative
}

function sampleAtAlong(
  points: LocalPoint[],
  targetAlong: number,
  cumulative = cumulativeDistances(points),
): PolylineSample | null {
  if (points.length < 2) return null
  const total = cumulative[cumulative.length - 1] ?? 0
  if (total <= 0) return null
  const distance = clamp(targetAlong, 0, total)
  let index = 0
  while (index < points.length - 2 && (cumulative[index + 1] ?? 0) < distance) {
    index += 1
  }
  const a = points[index]
  const b = points[index + 1] ?? a
  const span = (cumulative[index + 1] ?? 0) - cumulative[index]
  const t = span > 0 ? (distance - cumulative[index]) / span : 0
  const dx = b.x - a.x
  const dy = b.y - a.y
  const length = Math.hypot(dx, dy) || 1
  return {
    point: { x: a.x + dx * t, y: a.y + dy * t },
    tangent: { x: dx / length, y: dy / length },
    along: distance,
  }
}

function samplePolylineByDistance(
  points: LocalPoint[],
  spacing: number,
  skipStart = 0,
  skipEnd = 0,
): PolylineSample[] {
  const cumulative = cumulativeDistances(points)
  const total = cumulative[cumulative.length - 1] ?? 0
  if (total <= spacing) return []
  const samples: PolylineSample[] = []
  for (
    let distance = skipStart;
    distance <= total - skipEnd;
    distance += spacing
  ) {
    const sample = sampleAtAlong(points, distance, cumulative)
    if (sample) samples.push(sample)
  }
  return samples
}

function nearestAlongOnPolyline(
  points: LocalPoint[],
  target: LocalPoint,
): { along: number; distance: number } {
  let running = 0
  let bestAlong = 0
  let bestDistance = Number.POSITIVE_INFINITY
  for (let index = 0; index < points.length - 1; index += 1) {
    const a = points[index]
    const b = points[index + 1]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const lengthSq = dx * dx + dy * dy
    const length = Math.sqrt(lengthSq)
    const t =
      lengthSq > 0
        ? clamp(
            ((target.x - a.x) * dx + (target.y - a.y) * dy) / lengthSq,
            0,
            1,
          )
        : 0
    const px = a.x + dx * t
    const py = a.y + dy * t
    const distance = Math.hypot(target.x - px, target.y - py)
    if (distance < bestDistance) {
      bestDistance = distance
      bestAlong = running + length * t
    }
    running += length
  }
  return { along: bestAlong, distance: bestDistance }
}

function distanceToSegment(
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

function distanceToPolyline(point: LocalPoint, points: LocalPoint[]): number {
  let best = Number.POSITIVE_INFINITY
  for (let index = 0; index < points.length - 1; index += 1) {
    best = Math.min(best, distanceToSegment(point, points[index], points[index + 1]))
  }
  return best
}

function smoothstep01(t: number): number {
  const value = clamp(t, 0, 1)
  return value * value * (3 - 2 * value)
}

// ── Perfil vial ───────────────────────────────────────────────────────────

type RoadKind = 'road' | 'path' | 'track' | 'rail'

type RoadInfo = {
  road: PreparedRoad
  points: LocalPoint[]
  halfWidth: number
  total: number
  kind: RoadKind
  isElevated: boolean
  liftAt: (along: number) => number
  /** Altura de la superficie de rodadura en el eje a una distancia dada. */
  surfaceAt: (along: number) => number
  /** Altura para marcas viales: superficie del eje + offset. */
  markingAt: (point: LocalPoint) => number
}

function createRoadInfo(
  road: PreparedRoad,
  scene: PreparedManeuverScene,
): RoadInfo {
  const points = road.points
  const total = polylineLength(points)
  const subclass = road.subclass ?? null
  const kind: RoadKind =
    road.roadClass === 'rail'
      ? 'rail'
      : road.roadClass === 'path' ||
          subclass === 'footway' ||
          subclass === 'cycleway' ||
          subclass === 'steps' ||
          subclass === 'pedestrian'
        ? 'path'
        : road.roadClass === 'track'
          ? 'track'
          : 'road'
  let baseLift = 0
  if (kind !== 'path') {
    if (road.brunnel === 'bridge') {
      baseLift = 5.8 + Math.max(0, road.layer - 1) * 2.8
      if (kind === 'rail') baseLift -= 0.4
    } else if (road.layer > 0) {
      baseLift = road.layer * 3.4
      if (kind === 'rail') baseLift = Math.max(0, baseLift - 0.8)
    }
  }
  const isElevated = baseLift > 0.05 && total > 8
  const rampLength = isElevated
    ? Math.min(Math.max(7, baseLift * 2.2), total * 0.34)
    : 0
  const liftAt = (along: number): number => {
    if (!isElevated) return 0
    const startFactor = smoothstep01(along / rampLength)
    const endFactor = smoothstep01((total - along) / rampLength)
    return baseLift * Math.min(startFactor, endFactor)
  }
  const cumulative = cumulativeDistances(points)
  const terrainAtAlong = (along: number): number => {
    const sample = sampleAtAlong(points, along, cumulative)
    return sample ? sampleLocalTerrain(scene.terrain, sample.point) : 0
  }
  const surfaceAt = (along: number): number =>
    terrainAtAlong(along) + ROAD_TOP_OFFSET + liftAt(along)
  const markingAt = (point: LocalPoint): number => {
    const nearest = nearestAlongOnPolyline(points, point)
    // Sigue el terreno en cada vértice para no quedar enterrado en laderas.
    return (
      sampleLocalTerrain(scene.terrain, point) +
      ROAD_TOP_OFFSET +
      liftAt(nearest.along) +
      ROAD_MARKING_OFFSET
    )
  }
  return {
    road,
    points,
    halfWidth: road.halfWidth,
    total,
    kind,
    isElevated,
    liftAt,
    surfaceAt,
    markingAt,
  }
}

// ── Terreno ───────────────────────────────────────────────────────────────

type TintArea = {
  area: PreparedArea
  bounds: Bounds2D
  priority: number
  color: Color
  strength: number
}

function resolveAreaTint(
  area: PreparedArea,
  palette: ManeuverPalette,
): { color: Color; priority: number; strength: number } | null {
  const detail = (area.detail ?? '').toLowerCase()
  const subclass = (area.subclass ?? '').toLowerCase()
  if (area.kind === 'water') {
    return { color: new Color(palette.waterDeep), priority: 6, strength: 1 }
  }
  if (area.kind === 'landcover') {
    if (['wood', 'forest'].includes(detail) || ['wood', 'forest'].includes(subclass)) {
      return { color: new Color(palette.grassForest), priority: 2, strength: 0.86 }
    }
    if (['scrub', 'heath', 'shrubbery'].includes(detail) || ['scrub', 'heath', 'shrubbery'].includes(subclass)) {
      return { color: mixColor(new Color(palette.grass), new Color(palette.grassForest), 0.55), priority: 2, strength: 0.72 }
    }
    if (['sand', 'beach', 'dune'].includes(detail) || ['sand', 'beach', 'dune'].includes(subclass)) {
      return { color: new Color(palette.sand), priority: 3, strength: 0.9 }
    }
    if (['rock', 'bare_rock', 'scree', 'fell'].includes(detail) || ['bare_rock', 'scree', 'fell'].includes(subclass)) {
      return { color: new Color(palette.rock), priority: 3, strength: 0.8 }
    }
    if (['wetland', 'bog', 'marsh', 'swamp'].includes(detail) || ['wetland', 'bog', 'marsh', 'swamp'].includes(subclass)) {
      return { color: new Color(palette.wetland), priority: 3, strength: 0.82 }
    }
    if (['farmland', 'farm'].includes(detail) || ['farmland', 'farm', 'orchard', 'vineyard'].includes(subclass)) {
      return { color: new Color(palette.farmland), priority: 3, strength: 0.72 }
    }
    if (detail === 'ice') {
      return { color: new Color('#e5edf0'), priority: 3, strength: 0.9 }
    }
    if (
      ['grass', 'meadow', 'grassland'].includes(detail) ||
      ['park', 'garden', 'recreation_ground', 'village_green', 'meadow', 'grassland', 'grass'].includes(subclass)
    ) {
      return { color: new Color(palette.grassPark), priority: 2, strength: 0.55 }
    }
    return { color: new Color(palette.grassPark), priority: 1, strength: 0.35 }
  }
  if (area.kind === 'park') {
    return { color: new Color(palette.grassPark), priority: 3, strength: 0.78 }
  }
  if (['residential', 'neighbourhood', 'suburb', 'quarter', 'garages'].includes(detail)) {
    return { color: new Color(palette.urban), priority: 4, strength: 0.72 }
  }
  if (['commercial', 'retail'].includes(detail)) {
    return { color: new Color(palette.commercial), priority: 4, strength: 0.82 }
  }
  if (['industrial', 'railway', 'quarry'].includes(detail)) {
    return { color: new Color(palette.industrial), priority: 4, strength: 0.82 }
  }
  if (
    ['school', 'university', 'college', 'kindergarten', 'library', 'hospital', 'cemetery'].includes(
      detail,
    )
  ) {
    return { color: new Color(palette.grassCampus), priority: 3, strength: 0.66 }
  }
  if (['pitch', 'stadium', 'playground', 'track'].includes(detail)) {
    return { color: new Color(palette.pitch), priority: 4, strength: 0.76 }
  }
  if (['park', 'garden', 'recreation_ground'].includes(detail)) {
    return { color: new Color(palette.grassPark), priority: 3, strength: 0.72 }
  }
  return { color: new Color(palette.urbanLight), priority: 3, strength: 0.35 }
}

function buildTintAreas(
  scene: PreparedManeuverScene,
  palette: ManeuverPalette,
): TintArea[] {
  const tints: TintArea[] = []
  for (const area of scene.areas) {
    if (area.kind === 'water') continue
    const tint = resolveAreaTint(area, palette)
    if (!tint) continue
    tints.push({
      area,
      bounds: boundsOfPoints(area.rings.flat()),
      priority: tint.priority,
      color: tint.color,
      strength: tint.strength,
    })
  }
  tints.sort((a, b) => a.priority - b.priority)
  return tints
}

function roadProximity(
  point: LocalPoint,
  roads: Array<{ points: LocalPoint[]; halfWidth: number }>,
  extra: number,
): boolean {
  for (const road of roads) {
    if (distanceToPolyline(point, road.points) < road.halfWidth + extra) {
      return true
    }
  }
  return false
}

function buildingProximity(
  point: LocalPoint,
  boxes: Bounds2D[],
  margin: number,
): boolean {
  for (const box of boxes) {
    if (
      point.x >= box.minX - margin &&
      point.x <= box.maxX + margin &&
      point.y >= box.minY - margin &&
      point.y <= box.maxY + margin
    ) {
      return true
    }
  }
  return false
}

function createTerrainObject(
  scene: PreparedManeuverScene,
  palette: ManeuverPalette,
  textures: ManeuverTextures | null,
  track: <T extends { dispose: () => void }>(item: T) => T,
): { mesh: Mesh; material: Material } {
  const field = scene.terrain
  const { bounds, cols, rows, heights, stepX, stepY } = field
  const vertexCount = cols * rows
  const positions = new Float32Array(vertexCount * 3)
  const colors = new Float32Array(vertexCount * 3)
  const uvs = new Float32Array(vertexCount * 2)
  const indices: number[] = []

  const tintAreas = buildTintAreas(scene, palette)
  const proximityRoads = scene.roads
    .filter(
      (road) =>
        road.roadClass !== 'rail' &&
        road.roadClass !== 'path' &&
        road.brunnel !== 'bridge' &&
        road.layer <= 0,
    )
    .map((road) => ({ points: road.points, halfWidth: road.halfWidth }))
  const buildingBoxes = scene.buildings.map((building) =>
    boundsOfPoints(building.rings.flat()),
  )
  const grass = new Color(palette.grass)
  const grassDry = new Color(palette.grassDry)
  const grassForest = new Color(palette.grassForest)
  const urban = new Color(palette.urban)
  const urbanLight = new Color(palette.urbanLight)
  const rock = new Color(palette.rock)

  const heightsAt = (col: number, row: number): number =>
    heights[row * cols + col] ?? 0

  for (let row = 0; row < rows; row += 1) {
    const y = bounds.minY + row * stepY
    for (let col = 0; col < cols; col += 1) {
      const x = bounds.minX + col * stepX
      const index = row * cols + col
      const height = heights[index]
      positions[index * 3] = x
      positions[index * 3 + 1] = height
      positions[index * 3 + 2] = -y
      uvs[index * 2] = x / 9.5
      uvs[index * 2 + 1] = y / 9.5

      const point = { x, y }
      // Color base: mezcla de pasto con variación de ruido de baja frecuencia.
      const patch = valueNoise(x / 42 + 13.7, y / 42 - 8.3, 3)
      const fine = valueNoise(x / 11 - 4.1, y / 11 + 7.9, 9)
      let color = mixColor(grass, grassDry, clamp(patch * 0.7 + fine * 0.3, 0, 1))
      const forestNoise = valueNoise(x / 55 + 31.2, y / 55 + 17.4, 5)
      if (forestNoise > 0.62) {
        color = mixColor(color, grassForest, (forestNoise - 0.62) * 1.5)
      }

      // Cobertura/uso de suelo: gana la prioridad más alta.
      let bestPriority = -1
      let tintColor: Color | null = null
      let tintStrength = 0
      for (const tint of tintAreas) {
        if (tint.priority < bestPriority) continue
        if (
          x < tint.bounds.minX ||
          x > tint.bounds.maxX ||
          y < tint.bounds.minY ||
          y > tint.bounds.maxY
        ) {
          continue
        }
        if (!pointInRings(point, tint.area.rings)) continue
        if (tint.priority === bestPriority && tintColor) continue
        bestPriority = tint.priority
        tintColor = tint.color
        tintStrength = tint.strength
      }
      if (tintColor) {
        const variation = shade(tintColor, 0.1, hash2(Math.floor(x * 0.7), Math.floor(y * 0.7), 4))
        color = mixColor(color, variation, tintStrength)
      } else if (
        buildingProximity(point, buildingBoxes, 24) ||
        roadProximity(point, proximityRoads, 32)
      ) {
        const urbanStrength = 0.64 + fine * 0.16
        const paved = mixColor(urbanLight, urban, 1 - patch * 0.65)
        color = mixColor(color, paved, urbanStrength)
        // Manchas de tierra seca para que el suelo urbano no sea plano.
        const dry = valueNoise(x / 17 - 3.2, y / 17 + 6.4, 17)
        if (dry > 0.58) {
          color = mixColor(color, new Color(palette.soil), (dry - 0.58) * 0.9)
        }
      }

      // Pendiente: laderas fuertes se acercan a roca/tono seco.
      const hL = heightsAt(Math.max(0, col - 1), row)
      const hR = heightsAt(Math.min(cols - 1, col + 1), row)
      const hD = heightsAt(col, Math.max(0, row - 1))
      const hU = heightsAt(col, Math.min(rows - 1, row + 1))
      const slope = Math.hypot(
        (hR - hL) / (2 * stepX),
        (hU - hD) / (2 * stepY),
      )
      if (palette.terrainEnabled && slope > 0.22) {
        const rockMix = clamp((slope - 0.22) / 0.85, 0, 0.66)
        color = mixColor(color, shade(rock, 0.08, patch), rockMix)
      }
      // Ligero sombreado topográfico por elevación relativa.
      const elevationTone = clamp((height - field.minHeight) / Math.max(1, field.maxHeight - field.minHeight), 0, 1)
      color = brighten(color, 0.94 + elevationTone * 0.07)
      colors[index * 3] = color.r
      colors[index * 3 + 1] = color.g
      colors[index * 3 + 2] = color.b
    }
  }

  // Índices con winding hacia arriba.
  for (let row = 0; row < rows - 1; row += 1) {
    for (let col = 0; col < cols - 1; col += 1) {
      const v00 = row * cols + col
      const v10 = v00 + 1
      const v01 = v00 + cols
      const v11 = v01 + 1
      indices.push(v00, v10, v11, v00, v11, v01)
    }
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  geometry.setAttribute('color', new BufferAttribute(colors, 3))
  geometry.setAttribute('uv', new BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const material = new MeshStandardMaterial({
    vertexColors: true,
    map: palette.textured ? textures?.ground ?? null : null,
    roughness: 0.97,
    metalness: 0,
    side: DoubleSide,
  })
  const mesh = new Mesh(track(geometry), track(material))
  mesh.name = 'terrain'
  mesh.receiveShadow = true
  mesh.castShadow = false
  return { mesh, material }
}

// ── Construcción de vialidades ────────────────────────────────────────────

function addRoadMarkings(
  info: RoadInfo,
  scene: PreparedManeuverScene,
  palette: ManeuverPalette,
  whitePositions: number[],
  yellowPositions: number[],
): void {
  const { road, points, halfWidth, kind } = info
  if (kind !== 'road') return
  const white = new Color(palette.laneMarking)
  const yellow = new Color(palette.centerMarking)
  const height = (point: LocalPoint) => info.markingAt(point)
  const closed = road.closed
  const main =
    road.roadClass === 'motorway' ||
    road.roadClass === 'trunk' ||
    road.roadClass === 'primary' ||
    road.roadClass === 'secondary' ||
    road.roadClass === 'tertiary'
  const arterial =
    road.roadClass === 'motorway' ||
    road.roadClass === 'trunk' ||
    road.roadClass === 'primary' ||
    road.roadClass === 'secondary'
  if (road.roadClass === 'service') return
  const oneway = road.oneway === 1 || road.oneway === -1

  const addSolid = (offset: number, width: number, target: number[]) => {
    const strip = solidPolylineQuads(points, {
      offset,
      halfWidth: width / 2,
      height: (point) => height(point) + 0.002,
      closed,
    })
    for (const value of strip.positions) target.push(value)
  }
  const addDashed = (
    offset: number,
    width: number,
    dashLength: number,
    gapLength: number,
    target: number[],
  ) => {
    const strip = dashedPolylineQuads(points, {
      offset,
      halfWidth: width / 2,
      dashLength,
      gapLength,
      height,
      closed,
    })
    for (const value of strip.positions) target.push(value)
  }

  // Líneas de borde exteriores.
  if (main || road.roadClass === 'minor') {
    const inset = Math.max(0.42, Math.min(0.55, halfWidth * 0.12))
    const edgeWidth = main ? 0.13 : 0.09
    if (halfWidth - inset > 1.6) {
      addSolid(halfWidth - inset, edgeWidth, whitePositions)
      addSolid(-(halfWidth - inset), edgeWidth, whitePositions)
    }
  }

  if (oneway && main) {
    if (halfWidth > 7.2) {
      addDashed(0, 0.14, 3.2, 4.6, whitePositions)
      addDashed(halfWidth * 0.5, 0.13, 3.2, 4.6, whitePositions)
      addDashed(-halfWidth * 0.5, 0.13, 3.2, 4.6, whitePositions)
    } else if (halfWidth > 4.5) {
      addDashed(0, 0.13, 3.2, 4.6, whitePositions)
    }
  } else if (arterial) {
    // Doble raya amarilla central + carriles interiores.
    addSolid(0.2, 0.11, yellowPositions)
    addSolid(-0.2, 0.11, yellowPositions)
    if (halfWidth >= 5.6) {
      addDashed(halfWidth * 0.52, 0.13, 3.0, 4.4, whitePositions)
      addDashed(-halfWidth * 0.52, 0.13, 3.0, 4.4, whitePositions)
    }
  } else if (road.roadClass === 'tertiary') {
    addSolid(0.17, 0.1, yellowPositions)
    addSolid(-0.17, 0.1, yellowPositions)
    if (halfWidth >= 4.6) {
      addDashed(halfWidth * 0.5, 0.11, 2.8, 4.2, whitePositions)
      addDashed(-halfWidth * 0.5, 0.11, 2.8, 4.2, whitePositions)
    }
  } else if (road.roadClass === 'minor') {
    addDashed(0, 0.11, 2.8, 4.2, yellowPositions)
  }
  void scene
  void white
  void yellow
}

function appendViaductPier(
  concrete: ColoredMesh,
  terrainField: PreparedManeuverScene['terrain'],
  center: LocalPoint,
  tangent: LocalPoint,
  halfWidth: number,
  deckBottomY: number,
  palette: ManeuverPalette,
  seed: number,
): void {
  const normal = { x: -tangent.y, y: tangent.x }
  const groundY = sampleLocalTerrain(terrainField, center)
  if (deckBottomY - groundY < 1.4) return
  const pierColor = shade(new Color(palette.bridgePillar), 0.06, seed)
  const capHeight = 0.92
  const capBottom = deckBottomY - capHeight
  const capHalfWidth = halfWidth + 0.1
  // Dado superior (cabezal) atravesando el tablero.
  appendOrientedBox(
    concrete,
    center,
    normal,
    tangent,
    capHalfWidth,
    0.9,
    capBottom,
    deckBottomY,
    brighten(pierColor, 1.04),
    shade(pierColor, 0.05, 0.42),
    shade(pierColor, 0.06, 0.62),
  )
  const columnOffset = Math.max(1.7, halfWidth * 0.52)
  for (const sign of [-1, 1]) {
    const columnCenter = {
      x: center.x + normal.x * columnOffset * sign,
      y: center.y + normal.y * columnOffset * sign,
    }
    const columnGround = sampleLocalTerrain(terrainField, columnCenter)
    const footingTop = columnGround + 0.32
    // Zapata.
    appendOrientedBox(
      concrete,
      columnCenter,
      normal,
      tangent,
      1.3,
      1.1,
      columnGround - 0.7,
      footingTop,
      brighten(pierColor, 1.06),
      shade(pierColor, 0.08, 0.34),
      shade(pierColor, 0.07, 0.55),
    )
    // Columna.
    appendOrientedBox(
      concrete,
      columnCenter,
      normal,
      tangent,
      0.72,
      0.72,
      footingTop - 0.05,
      Math.max(footingTop + 0.1, capBottom),
      shade(pierColor, 0.04, 0.58),
      shade(pierColor, 0.08, 0.36),
      shade(pierColor, 0.07, 0.66),
    )
  }
}

function appendCrosswalk(
  positions: number[],
  point: LocalPoint,
  tangent: LocalPoint,
  halfWidth: number,
  heightAt: (point: LocalPoint) => number,
): void {
  const stripeUsable = halfWidth - 0.95
  if (stripeUsable < 1.2) return
  const stripeWidth = 0.48
  const stripeGap = 0.52
  const stripeLength = 2.8
  const count = Math.max(3, Math.floor((stripeUsable * 2 + stripeGap) / (stripeWidth + stripeGap)))
  const normal = { x: -tangent.y, y: tangent.x }
  const total = count * stripeWidth + (count - 1) * stripeGap
  for (let index = 0; index < count; index += 1) {
    const offset = -total / 2 + stripeWidth / 2 + index * (stripeWidth + stripeGap)
    const center = {
      x: point.x + normal.x * offset,
      y: point.y + normal.y * offset,
    }
    const a = {
      x: center.x - tangent.x * (stripeLength / 2) - normal.x * (stripeWidth / 2),
      y: center.y - tangent.y * (stripeLength / 2) - normal.y * (stripeWidth / 2),
    }
    const b = {
      x: center.x + tangent.x * (stripeLength / 2) - normal.x * (stripeWidth / 2),
      y: center.y + tangent.y * (stripeLength / 2) - normal.y * (stripeWidth / 2),
    }
    const c = {
      x: center.x + tangent.x * (stripeLength / 2) + normal.x * (stripeWidth / 2),
      y: center.y + tangent.y * (stripeLength / 2) + normal.y * (stripeWidth / 2),
    }
    const d = {
      x: center.x - tangent.x * (stripeLength / 2) + normal.x * (stripeWidth / 2),
      y: center.y - tangent.y * (stripeLength / 2) + normal.y * (stripeWidth / 2),
    }
    const quad = buildFlatPolygonMeshData(
      [[a, b, c, d]],
      0,
    )
    // Reasigna altura por vértice para seguir el perfil vial.
    for (let vertex = 0; vertex < quad.positions.length; vertex += 3) {
      const localX = quad.positions[vertex]
      const localZ = quad.positions[vertex + 2]
      quad.positions[vertex + 1] = heightAt({ x: localX, y: -localZ })
    }
    positions.push(...quad.positions)
  }
}

function appendCrosswalksAndArrows(
  infos: RoadInfo[],
  scene: PreparedManeuverScene,
  whitePositions: number[],
): void {
  if (scene.kind !== 'turn' && scene.kind !== 'lanes' && scene.kind !== 'roundabout') {
    return
  }
  const candidates = infos
    .filter(
      (info) =>
        info.kind === 'road' &&
        !info.isElevated &&
        !info.road.closed &&
        (info.road.roadClass === 'primary' ||
          info.road.roadClass === 'secondary' ||
          info.road.roadClass === 'tertiary'),
    )
    .map((info) => ({
      info,
      closest: nearestAlongOnPolyline(info.points, scene.focus),
    }))
    .filter(
      ({ info, closest }) =>
        closest.distance <= info.halfWidth * 0.9 + 2.8,
    )
    .sort((a, b) => a.closest.distance - b.closest.distance)

  let painted = 0
  const addLine = (
    info: RoadInfo,
    along: number,
    lateralOffset: number,
    halfWidth: number,
    tangent: LocalPoint,
  ) => {
    const point = sampleAtAlong(info.points, along)
    if (!point) return
    const normal = { x: -tangent.y, y: tangent.x }
    const center = {
      x: point.point.x + normal.x * lateralOffset,
      y: point.point.y + normal.y * lateralOffset,
    }
    const a = {
      x: center.x - normal.x * halfWidth - tangent.x * 0.2,
      y: center.y - normal.y * halfWidth - tangent.y * 0.2,
    }
    const b = {
      x: center.x + normal.x * halfWidth - tangent.x * 0.2,
      y: center.y + normal.y * halfWidth - tangent.y * 0.2,
    }
    const c = {
      x: center.x + normal.x * halfWidth + tangent.x * 0.2,
      y: center.y + normal.y * halfWidth + tangent.y * 0.2,
    }
    const d = {
      x: center.x - normal.x * halfWidth + tangent.x * 0.2,
      y: center.y - normal.y * halfWidth + tangent.y * 0.2,
    }
    const quad = buildFlatPolygonMeshData([[a, b, c, d]], 0)
    for (let vertex = 0; vertex < quad.positions.length; vertex += 3) {
      const localX = quad.positions[vertex]
      const localZ = quad.positions[vertex + 2]
      quad.positions[vertex + 1] = info.markingAt({ x: localX, y: -localZ }) + 0.003
    }
    whitePositions.push(...quad.positions)
  }

  for (const { info, closest } of candidates) {
    if (painted >= 10) break
    const offset = Math.max(11.5, info.halfWidth + 5.0)
    for (const direction of [-1, 1]) {
      if (painted >= 10) break
      const along = closest.along + direction * offset
      const sample = sampleAtAlong(info.points, along)
      if (!sample) continue
      appendCrosswalk(
        whitePositions,
        sample.point,
        sample.tangent,
        info.halfWidth,
        info.markingAt,
      )
      // Línea de alto antes del paso peatonal, en el lado derecho del sentido.
      const stopAlong = along - direction * 2.1
      const stopSample = sampleAtAlong(info.points, stopAlong)
      if (stopSample) {
        addLine(
          info,
          stopAlong,
          info.halfWidth * 0.5,
          info.halfWidth * 0.44,
          stopSample.tangent,
        )
      }
      painted += 1
    }
  }

  // Flechas de carril en el acceso al cruce (giros/carriles).
  if (scene.kind === 'turn' || scene.kind === 'lanes') {
    const arrowRoad = candidates[0]?.info
    if (!arrowRoad) return
    const nearest = nearestAlongOnPolyline(arrowRoad.points, scene.focus)
    const arrowLanes = [-0.5, 0.5]
    for (const lane of arrowLanes) {
      for (const alongDelta of [-16, -26, 15, 25]) {
        const along = nearest.along + alongDelta
        const sample = sampleAtAlong(arrowRoad.points, along)
        if (!sample) continue
        const { point, tangent } = sample
        const normal = { x: -tangent.y, y: tangent.x }
        const towardFocus = alongDelta < 0 ? 1 : -1
        const dir = {
          x: tangent.x * towardFocus,
          y: tangent.y * towardFocus,
        }
        const sideNormal = { x: -dir.y, y: dir.x }
        const center = {
          x: point.x + normal.x * lane * arrowRoad.halfWidth,
          y: point.y + normal.y * lane * arrowRoad.halfWidth,
        }
        const halfShaft = 0.22
        const shaftLength = 2.3
        const headLength = 1.3
        const headHalfWidth = 0.8
        const tail = {
          x: center.x - dir.x * 2.2,
          y: center.y - dir.y * 2.2,
        }
        const neck = {
          x: center.x + dir.x * (shaftLength - 2.2 + headLength * 0),
          y: center.y + dir.y * (shaftLength - 2.2 + headLength * 0),
        }
        const arrowPolygon: LocalPoint[] = [
          { x: tail.x + sideNormal.x * halfShaft, y: tail.y + sideNormal.y * halfShaft },
          { x: neck.x + sideNormal.x * halfShaft, y: neck.y + sideNormal.y * halfShaft },
          {
            x: neck.x + sideNormal.x * headHalfWidth,
            y: neck.y + sideNormal.y * headHalfWidth,
          },
          {
            x: center.x + dir.x * (shaftLength + headLength * 0.4),
            y: center.y + dir.y * (shaftLength + headLength * 0.4),
          },
          {
            x: neck.x - sideNormal.x * headHalfWidth,
            y: neck.y - sideNormal.y * headHalfWidth,
          },
          { x: neck.x - sideNormal.x * halfShaft, y: neck.y - sideNormal.y * halfShaft },
          { x: tail.x - sideNormal.x * halfShaft, y: tail.y - sideNormal.y * halfShaft },
        ]
        const mesh = buildFlatPolygonMeshData([arrowPolygon], 0)
        for (let vertex = 0; vertex < mesh.positions.length; vertex += 3) {
          const localX = mesh.positions[vertex]
          const localZ = mesh.positions[vertex + 2]
          mesh.positions[vertex + 1] =
            arrowRoad.markingAt({ x: localX, y: -localZ }) + 0.002
        }
        whitePositions.push(...mesh.positions)
      }
    }
  }
}

// ── Edificios ─────────────────────────────────────────────────────────────

function buildBuildings(
  scene: PreparedManeuverScene,
  palette: ManeuverPalette,
  parts: {
    buildingTops: ColoredMesh
    buildingSides: ColoredMesh
    windows: ColoredMesh
  },
): void {
  const { buildingTops, buildingSides, windows } = parts
  const wallPalette = palette.buildingWalls.map((value) => new Color(value))
  const roofPalette = palette.buildingTops.map((value) => new Color(value))
  const accent = new Color(palette.buildingAccent)
  const glass = new Color(palette.windowGlass)
  const glassReflection = new Color(palette.windowReflection)
  const glassLit = new Color(palette.windowLit)
  const roofUnit = new Color(palette.roofUnit)

  for (const building of scene.buildings) {
    const outer = building.rings[0]
    if (!outer || outer.length < 3) continue
    const bounds = boundsOfPoints(outer)
    const width = bounds.maxX - bounds.minX
    const depth = bounds.maxY - bounds.minY
    const area = Math.abs(polygonArea(outer))
    const seed = (building.seed * 0.61803398875 + 0.17) % 1
    const seed2 = ((building.seed + 3) * 0.381966 + 0.11) % 1

    const centroid = outer.reduce(
      (sum, point) => ({ x: sum.x + point.x, y: sum.y + point.y }),
      { x: 0, y: 0 },
    )
    centroid.x /= outer.length
    centroid.y /= outer.length

    let groundMin = sampleLocalTerrain(scene.terrain, centroid)
    for (const point of outer) {
      groundMin = Math.min(groundMin, sampleLocalTerrain(scene.terrain, point))
    }
    const baseGround = groundMin - 0.12
    const wallBottom = baseGround + building.minHeight
    const topY = wallBottom + building.height
    const foundationY = baseGround - 1.5

    let wallColor = wallPalette[Math.floor(seed * wallPalette.length) % wallPalette.length]
    const parsed = palette.textured
      ? parseCssColour(building.colour)
      : null
    if (parsed) {
      wallColor = mixColor(wallColor, parsed, 0.62)
    }
    wallColor = shade(wallColor, 0.07, seed2)
    const roofColor = shade(
      roofPalette[Math.floor(seed2 * roofPalette.length) % roofPalette.length],
      0.08,
      seed,
    )

    const mesh = buildExtrudedPolygonMeshData(
      building.rings,
      foundationY,
      Math.max(2, topY - foundationY),
    )
    appendColored(buildingTops, mesh.top, roofColor)
    appendColoredGradientY(
      buildingSides,
      mesh.sides,
      wallColor,
      baseGround,
      topY,
      0.68,
      0.92,
    )

    // Zócalo perimetral que da escala humana y detalle de calle.
    if (building.height > 4.2) {
      const plinthHeight = 0.85
      const plinth = buildRibbonMeshData(
        [...outer, outer[0]],
        0.07,
        wallBottom + plinthHeight,
        plinthHeight,
        true,
      )
      appendColored(
        buildingSides,
        plinth.sides,
        shade(mixColor(wallColor, accent, 0.35), 0.08, 0.22),
      )
      appendColored(buildingTops, plinth.top, brighten(accent, 0.96))
    }

    // Ventanas: rejilla determinista sobre cada fachada exterior.
    const ringArea = polygonArea(outer)
    const floorHeight = 3.05
    const rowsCount = Math.max(
      1,
      Math.min(16, Math.floor((topY - wallBottom - 1.2) / floorHeight)),
    )
    const random = {
      state: Math.floor(seed * 1e9) + 17,
      next() {
        this.state = (this.state * 1664525 + 1013904223) >>> 0
        return this.state / 4294967296
      },
    }
    for (let edgeIndex = 0; edgeIndex < outer.length; edgeIndex += 1) {
      const a = outer[edgeIndex]
      const b = outer[(edgeIndex + 1) % outer.length]
      const dx = b.x - a.x
      const dy = b.y - a.y
      const length = Math.hypot(dx, dy)
      if (length < 3.2) continue
      const tangent = { x: dx / length, y: dy / length }
      const sign = ringArea >= 0 ? 1 : -1
      const outward = { x: (dy / length) * sign, y: (-dx / length) * sign }
      const columns = Math.max(1, Math.floor(length / 2.65))
      const spacing = length / columns
      const windowWidth = Math.min(1.08, spacing * 0.43)
      const windowHeight = 1.46
      const offset = 0.055
      for (let col = 0; col < columns; col += 1) {
        const along = (col + 0.5) * spacing
        const baseCenter = {
          x: a.x + tangent.x * along + outward.x * offset,
          y: a.y + tangent.y * along + outward.y * offset,
        }
        for (let row = 0; row < rowsCount; row += 1) {
          const centerY = wallBottom + 1.95 + row * floorHeight
          if (centerY + windowHeight / 2 > topY - 0.35) continue
          if (random.next() < 0.06) continue
          const lit = random.next() < 0.08
          const reflectMix = random.next()
          const windowColor = lit
            ? shade(glassLit, 0.12, random.next())
            : mixColor(glass, glassReflection, reflectMix * 0.7)
          const halfW = windowWidth / 2
          const halfH = windowHeight / 2
          const p1 = {
            x: baseCenter.x - tangent.x * halfW,
            y: baseCenter.y - tangent.y * halfW,
          }
          const p2 = {
            x: baseCenter.x + tangent.x * halfW,
            y: baseCenter.y + tangent.y * halfW,
          }
          pushColoredQuad(
            windows,
            world(p1, centerY - halfH),
            world(p2, centerY - halfH),
            world(p2, centerY + halfH),
            world(p1, centerY + halfH),
            windowColor,
          )
        }
      }
    }

    // Techo inclinado para casas pequeñas; azotea plana con peto para el resto.
    const pitched =
      palette.terrainEnabled &&
      tryAppendPitchedRoof(
        building,
        outer,
        topY,
        roofColor,
        wallColor,
        buildingTops,
        buildingSides,
      )
    if (pitched) continue

    // Peto perimetral.
    const closedOuter = [...outer, outer[0]]
    const parapet = buildRibbonMeshData(closedOuter, 0.22, topY + 0.4, 0.4, true)
    appendColored(buildingTops, parapet.top, brighten(accent, 0.98))
    appendColoredGradientY(
      buildingSides,
      parapet.sides,
      accent,
      topY,
      topY + 0.4,
      0.78,
    )

    // Segundo nivel retranqueado en edificios grandes.
    if (outer.length >= 3 && width > 9 && depth > 9 && area > 95) {
      const inset = 0.82
      const insetRings = building.rings.map((ring) =>
        ring.map((point) => ({
          x: centroid.x + (point.x - centroid.x) * inset,
          y: centroid.y + (point.y - centroid.y) * inset,
        })),
      )
      const tierHeight = 0.65 + seed * 0.5
      const tier = buildExtrudedPolygonMeshData(
        insetRings,
        topY,
        tierHeight,
      )
      appendColored(
        buildingTops,
        tier.top,
        shade(mixColor(roofColor, accent, 0.35), 0.08, seed2),
      )
      appendColoredGradientY(
        buildingSides,
        tier.sides,
        wallColor,
        topY,
        topY + tierHeight,
        0.82,
        0.95,
      )

      // Equipos de azotea (unidades HVAC / tinacos) en azoteas amplias.
      const tierTopY = topY + tierHeight
      if (area > 140) {
        const first = outer[0]
        const second = outer[1]
        const edgeLength = Math.max(
          0.001,
          Math.hypot(second.x - first.x, second.y - first.y),
        )
        const ux = {
          x: (second.x - first.x) / edgeLength,
          y: (second.y - first.y) / edgeLength,
        }
        const vx = { x: -ux.y, y: ux.x }
        const units = 1 + Math.floor(seed * 2)
        for (let unit = 0; unit < units; unit += 1) {
          const unitSeed = hash2(building.seed, unit, 2)
          const shiftU = (unitSeed - 0.5) * width * 0.34
          const shiftV = (hash2(building.seed, unit + 5, 3) - 0.5) * depth * 0.34
          const center = {
            x: centroid.x + ux.x * shiftU + vx.x * shiftV,
            y: centroid.y + ux.y * shiftU + vx.y * shiftV,
          }
          const halfUnitWidth = Math.min(1.6, width * 0.09)
          const halfUnitLength = Math.min(1.25, depth * 0.09)
          const unitHeight = 0.55 + unitSeed * 0.6
          appendOrientedBox(
            buildingTops,
            center,
            ux,
            vx,
            halfUnitWidth,
            halfUnitLength,
            tierTopY,
            tierTopY + unitHeight,
            brighten(roofUnit, 1.05),
            shade(roofUnit, 0.08, unitSeed),
          )
        }
      }
    } else if (area > 65) {
      const first = outer[0]
      const second = outer[1]
      const edgeLength = Math.max(
        0.001,
        Math.hypot(second.x - first.x, second.y - first.y),
      )
      const ux = {
        x: (second.x - first.x) / edgeLength,
        y: (second.y - first.y) / edgeLength,
      }
      const vx = { x: -ux.y, y: ux.x }
      const unitSeed = hash2(building.seed, 9, 5)
      const shift = (unitSeed - 0.5) * Math.min(width, depth) * 0.22
      const center = {
        x: centroid.x + ux.x * shift,
        y: centroid.y + ux.y * shift,
      }
      const unitHeight = 0.5 + seed2 * 0.55
      appendOrientedBox(
        buildingTops,
        center,
        ux,
        vx,
        Math.min(1.2, width * 0.1),
        Math.min(0.95, depth * 0.1),
        topY,
        topY + unitHeight,
        brighten(roofUnit, 1.04),
        shade(roofUnit, 0.08, unitSeed),
      )
    }
  }
}

function tryAppendPitchedRoof(
  building: PreparedBuilding,
  outer: LocalPoint[],
  topY: number,
  roofColor: Color,
  wallColor: Color,
  tops: ColoredMesh,
  sides: ColoredMesh,
): boolean {
  if (building.rings.length > 1 || outer.length < 4 || outer.length > 6) {
    return false
  }
  const area = Math.abs(polygonArea(outer))
  if (area < 34 || area > 420) return false
  // El lado más largo define la dirección de la cumbrera.
  let bestIndex = 0
  let bestLength = 0
  for (let index = 0; index < outer.length; index += 1) {
    const a = outer[index]
    const b = outer[(index + 1) % outer.length]
    const length = pointDistance(a, b)
    if (length > bestLength) {
      bestLength = length
      bestIndex = index
    }
  }
  if (bestLength < 5) return false
  const a = outer[bestIndex]
  const b = outer[(bestIndex + 1) % outer.length]
  const ux = { x: (b.x - a.x) / bestLength, y: (b.y - a.y) / bestLength }
  const vx = { x: -ux.y, y: ux.x }
  let uMin = Number.POSITIVE_INFINITY
  let uMax = Number.NEGATIVE_INFINITY
  let vMin = Number.POSITIVE_INFINITY
  let vMax = Number.NEGATIVE_INFINITY
  for (const point of outer) {
    const u = point.x * ux.x + point.y * ux.y
    const v = point.x * vx.x + point.y * vx.y
    uMin = Math.min(uMin, u)
    uMax = Math.max(uMax, u)
    vMin = Math.min(vMin, v)
    vMax = Math.max(vMax, v)
  }
  const along = uMax - uMin
  const across = vMax - vMin
  if (along <= across) return false
  const rectArea = along * across
  if (rectArea <= 0 || area / rectArea < 0.8) return false
  if (across < 4.5 || along / across > 3.2) return false
  // Probabilidad determinista según el edificio.
  const chance = hash2(building.seed, 7, 11)
  if (chance < 0.28) return false
  const overhang = 0.42
  const roofHeight = clamp(across * 0.27, 1.15, 2.35)
  const ridgeY = topY + roofHeight
  const vMid = (vMin + vMax) / 2
  const toLocal = (u: number, v: number): LocalPoint => ({
    x: ux.x * u + vx.x * v,
    y: ux.y * u + vx.y * v,
  })
  const eaveLo = vMin - overhang
  const eaveHi = vMax + overhang
  const uLo = uMin - overhang
  const uHi = uMax + overhang
  const A = toLocal(uLo, eaveLo)
  const B = toLocal(uHi, eaveLo)
  const C = toLocal(uHi, eaveHi)
  const D = toLocal(uLo, eaveHi)
  const R1 = toLocal(uLo + overhang * 0.6, vMid)
  const R2 = toLocal(uHi - overhang * 0.6, vMid)
  const roofTone = shade(roofColor, 0.06, 0.45)
  pushColoredQuad(
    tops,
    world(A, topY),
    world(B, topY),
    world(R2, ridgeY),
    world(R1, ridgeY),
    roofTone,
  )
  pushColoredQuad(
    tops,
    world(D, topY),
    world(C, topY),
    world(R2, ridgeY),
    world(R1, ridgeY),
    brighten(roofTone, 1.04),
  )
  // Triángulos de hastial en los extremos.
  const g1 = toLocal(uMin, vMin)
  const g2 = toLocal(uMin, vMax)
  const g3 = toLocal(uMax, vMin)
  const g4 = toLocal(uMax, vMax)
  const ridgeMin = toLocal(uMin, vMid)
  const ridgeMax = toLocal(uMax, vMid)
  const gable = brighten(wallColor, 0.86)
  pushColoredTriangle(
    sides,
    world(g1, topY),
    world(g2, topY),
    world(ridgeMin, ridgeY),
    gable,
  )
  pushColoredTriangle(
    sides,
    world(g3, topY),
    world(g4, topY),
    world(ridgeMax, ridgeY),
    gable,
  )
  return true
}

// ── Vegetación ────────────────────────────────────────────────────────────

type TreeDescriptor = {
  x: number
  y: number
  baseY: number
  height: number
  radius: number
  conifer: boolean
  shrub: boolean
  colorSeed: number
  rotation: number
}

function collectTreeDescriptors(
  scene: PreparedManeuverScene,
  palette: ManeuverPalette,
  roadInfos: RoadInfo[],
): TreeDescriptor[] {
  if (!scene.options.includeVegetation) return []
  const maxTrees = palette.terrainEnabled ? 460 : 240
  const descriptors: TreeDescriptor[] = []
  const waterAreas = scene.areas.filter((area) => area.kind === 'water')
  const roadGeometries = roadInfos
    .filter((info) => info.kind === 'road' || info.kind === 'rail')
    .map((info) => ({ points: info.points, halfWidth: info.halfWidth }))
  const buildingBounds = scene.buildings.map((building) => ({
    rings: building.rings,
    bounds: boundsOfPoints(building.rings.flat()),
  }))

  const isFree = (point: LocalPoint): boolean => {
    if (
      point.x < scene.terrain.bounds.minX + 6 ||
      point.x > scene.terrain.bounds.maxX - 6 ||
      point.y < scene.terrain.bounds.minY + 6 ||
      point.y > scene.terrain.bounds.maxY - 6
    ) {
      return false
    }
    // Lejos de la ruta resaltada.
    if (
      distanceToPolyline(point, scene.route.ribbon) <
      scene.options.routeHalfWidthM + 2.5
    ) {
      return false
    }
    // Lejos de vialidades.
    if (roadProximity(point, roadGeometries, 2.3)) return false
    // Fuera de edificios y su margen.
    for (const building of buildingBounds) {
      if (
        point.x < building.bounds.minX - 2.4 ||
        point.x > building.bounds.maxX + 2.4 ||
        point.y < building.bounds.minY - 2.4 ||
        point.y > building.bounds.maxY + 2.4
      ) {
        continue
      }
      if (pointInRings(point, building.rings)) return false
      if (
        point.x > building.bounds.minX - 1.6 &&
        point.x < building.bounds.maxX + 1.6 &&
        point.y > building.bounds.minY - 1.6 &&
        point.y < building.bounds.maxY + 1.6
      ) {
        return false
      }
    }
    // Fuera del agua.
    for (const water of waterAreas) {
      if (pointInRings(point, water.rings)) return false
    }
    return true
  }

  type TreeZone = {
    area: PreparedArea
    bounds: Bounds2D
    spacing: number
    skip: number
    clump: number
    coniferChance: number
    shrubChance: number
    priority: number
  }
  const zones: TreeZone[] = []
  for (const area of scene.areas) {
    const detail = (area.detail ?? '').toLowerCase()
    const subclass = (area.subclass ?? '').toLowerCase()
    let zone: Omit<TreeZone, 'area' | 'bounds'> | null = null
    if (
      area.kind === 'landcover' &&
      (['wood', 'forest'].includes(detail) || ['wood', 'forest'].includes(subclass))
    ) {
      zone = {
        spacing: 4.8,
        skip: 0.08,
        clump: 0.08,
        coniferChance: 0.28,
        shrubChance: 0.08,
        priority: 0,
      }
    } else if (
      area.kind === 'landcover' &&
      (['scrub', 'heath', 'shrubbery'].includes(detail) ||
        ['scrub', 'heath', 'shrubbery'].includes(subclass))
    ) {
      zone = {
        spacing: 5.4,
        skip: 0.22,
        clump: 0.16,
        coniferChance: 0.1,
        shrubChance: 0.45,
        priority: 1,
      }
    } else if (
      area.kind === 'park' ||
      (area.kind === 'landcover' &&
        (['grass', 'meadow', 'grassland'].includes(detail) ||
          ['park', 'garden', 'recreation_ground', 'village_green', 'meadow', 'grassland', 'grass'].includes(
            subclass,
          ))) ||
      (area.kind === 'landuse' &&
        ['school', 'university', 'college', 'kindergarten', 'cemetery', 'pitch', 'stadium', 'playground', 'recreation_ground'].includes(
          detail,
        ))
    ) {
      const campus = area.kind === 'landuse'
      zone = {
        spacing: campus ? 8.8 : 6.2,
        skip: campus ? 0.42 : 0.16,
        clump: campus ? 0.34 : 0.26,
        coniferChance: 0.18,
        shrubChance: 0.22,
        priority: campus ? 3 : 2,
      }
    }
    if (!zone) continue
    zones.push({
      ...zone,
      area,
      bounds: boundsOfPoints(area.rings.flat()),
    })
  }
  zones.sort((a, b) => a.priority - b.priority)

  for (const zone of zones) {
    const { bounds, area, spacing } = zone
    const minX = Math.max(bounds.minX, scene.terrain.bounds.minX + 6)
    const maxX = Math.min(bounds.maxX, scene.terrain.bounds.maxX - 6)
    const minY = Math.max(bounds.minY, scene.terrain.bounds.minY + 6)
    const maxY = Math.min(bounds.maxY, scene.terrain.bounds.maxY - 6)
    if (maxX <= minX || maxY <= minY) continue
    const zoneArea = Math.abs(polygonArea(area.rings[0]))
    const baseLimit = zone.priority === 0 ? 58 : zone.priority === 3 ? 24 : 50
    const zoneLimit = Math.max(5, Math.min(baseLimit, Math.round(zoneArea / 140)))
    let zoneTrees = 0
    const spanX = maxX - minX
    const spanY = maxY - minY
    // Muestreo estratificado aleatorio determinista: evita filas visibles.
    const targetCandidates = Math.max(
      36,
      Math.min(1200, Math.ceil((spanX * spanY) / (spacing * spacing)) * 2),
    )
    for (let sampleIndex = 0; sampleIndex < targetCandidates; sampleIndex += 1) {
      if (descriptors.length >= maxTrees || zoneTrees >= zoneLimit) break
      const rx = hash2(sampleIndex * 1.137 + zone.priority * 7.1, 3.7, 91)
      const ry = hash2(sampleIndex * 0.713 + zone.priority * 3.3, 9.1, 97)
      const point = {
        x: minX + rx * spanX,
        y: minY + ry * spanY,
      }
      const roll = hash2(point.x, point.y, zone.priority + 8)
      if (roll < zone.skip) continue
      const clump = valueNoise(point.x / 25 + 11.3, point.y / 25 - 7.7, 61)
      if (clump < zone.clump) continue
      if (!pointInRings(point, area.rings)) continue
      if (!isFree(point)) continue
      const heightRoll = hash2(point.x, point.y, 21)
      const baseHeight = zone.priority === 0 ? 5.0 + heightRoll * 4.1 : 4.0 + heightRoll * 3.4
      const shrub = hash2(point.x, point.y, 27) < zone.shrubChance
      const conifer = !shrub && hash2(point.x, point.y, 31) < zone.coniferChance
      const baseY = sampleLocalTerrain(scene.terrain, point)
      const height = shrub ? baseHeight * 0.36 : baseHeight
      descriptors.push({
        x: point.x,
        y: point.y,
        baseY,
        height,
        radius: shrub
          ? 1.25 + heightRoll * 0.85
          : conifer
            ? baseHeight * 0.27
            : baseHeight * (0.32 + heightRoll * 0.06),
        conifer,
        shrub,
        colorSeed: hash2(point.x * 1.31, point.y * 0.77, 41),
        rotation: hash2(point.x, point.y, 43) * Math.PI * 2,
      })
      zoneTrees += 1
    }
    if (descriptors.length >= maxTrees) break
  }

  // Arbolado de alineación en vialidades urbanas superficiales.
  let streetTrees = 0
  for (const info of roadInfos) {
    if (streetTrees >= 44) break
    if (
      !(
        info.kind === 'road' &&
        !info.isElevated &&
        !info.road.closed &&
        info.total > 28 &&
        ['primary', 'secondary', 'tertiary'].includes(info.road.roadClass)
      )
    ) {
      continue
    }
    let side = info.road.seed % 2 === 0 ? 1 : -1
    for (const sample of samplePolylineByDistance(info.points, 24, 10, 7)) {
      if (streetTrees >= 44) break
      const normal = { x: -sample.tangent.y, y: sample.tangent.x }
      const lateral =
        info.halfWidth + 2.8 + hash2(sample.along, info.road.seed, 5) * 0.5
      const point = {
        x: sample.point.x + normal.x * lateral * side,
        y: sample.point.y + normal.y * lateral * side,
      }
      side *= -1
      if (
        Math.hypot(point.x - scene.focus.x, point.y - scene.focus.y) < 14 ||
        !isFree(point)
      ) {
        continue
      }
      const hRoll = hash2(point.x * 1.7, point.y * 1.3, 17)
      const height = 4.4 + hRoll * 2.3
      descriptors.push({
        x: point.x,
        y: point.y,
        baseY: sampleLocalTerrain(scene.terrain, point),
        height,
        radius: height * (0.3 + hRoll * 0.06),
        conifer: false,
        shrub: false,
        colorSeed: hash2(point.x * 1.13, point.y * 0.91, 47),
        rotation: hRoll * Math.PI * 2,
      })
      streetTrees += 1
    }
  }
  return descriptors
}

function createVegetationObjects(
  descriptors: TreeDescriptor[],
  palette: ManeuverPalette,
  track: <T extends { dispose: () => void }>(item: T) => T,
): { meshes: Mesh[]; trees: number } {
  const meshes: Mesh[] = []
  if (descriptors.length === 0) return { meshes, trees: 0 }
  const broadleaf = descriptors.filter((tree) => !tree.conifer && !tree.shrub)
  const shrubs = descriptors.filter((tree) => tree.shrub)
  const conifers = descriptors.filter((tree) => tree.conifer)
  const trunkTrees = descriptors.filter((tree) => !tree.shrub)
  const dummy = new Object3D()
  const applyMatrix = (
    tree: TreeDescriptor,
    y: number,
    scaleX: number,
    scaleY: number,
    scaleZ: number,
    offsetX = 0,
    offsetZ = 0,
  ) => {
    dummy.position.set(tree.x + offsetX, y, -tree.y + offsetZ)
    dummy.rotation.set(0, tree.rotation, 0)
    dummy.scale.set(scaleX, scaleY, scaleZ)
    dummy.updateMatrix()
  }

  if (trunkTrees.length > 0) {
    const geometry = track(new CylinderGeometry(0.16, 0.3, 1, 5, 1))
    const material = track(
      new MeshLambertMaterial({ color: new Color(palette.treeTrunk) }),
    )
    const trunks = new InstancedMesh(geometry, material, trunkTrees.length)
    trunks.name = 'tree-trunks'
    const trunkColor = new Color(palette.treeTrunk)
    trunkTrees.forEach((tree, index) => {
      const trunkHeight = tree.height * 0.36
      applyMatrix(tree, tree.baseY + trunkHeight / 2, 0.95, trunkHeight, 0.95)
      trunks.setMatrixAt(index, dummy.matrix)
      trunks.setColorAt(index, shade(trunkColor, 0.12, tree.colorSeed))
    })
    trunks.instanceMatrix.needsUpdate = true
    if (trunks.instanceColor) trunks.instanceColor.needsUpdate = true
    trunks.castShadow = true
    trunks.receiveShadow = true
    meshes.push(trunks)
  }

  if (broadleaf.length * 2 + shrubs.length > 0) {
    const canopyColors = palette.treeCanopy.map((value) => new Color(value))
    const geometry = track(new IcosahedronGeometry(1, 1))
    const material = track(
      new MeshLambertMaterial({ color: 0xffffff, flatShading: true }),
    )
    const count = broadleaf.length * 2 + shrubs.length
    const canopy = new InstancedMesh(geometry, material, count)
    canopy.name = 'tree-canopies'
    let index = 0
    const addCanopy = (
      tree: TreeDescriptor,
      y: number,
      rx: number,
      ry: number,
      rz: number,
      offsetX: number,
      offsetZ: number,
      colorShift: number,
    ) => {
      applyMatrix(tree, y, rx, ry, rz, offsetX, offsetZ)
      canopy.setMatrixAt(index, dummy.matrix)
      const color = canopyColors[
        Math.floor(tree.colorSeed * canopyColors.length) % canopyColors.length
      ]
      canopy.setColorAt(index, shade(color, 0.17, (tree.colorSeed + colorShift) % 1))
      index += 1
    }
    for (const tree of broadleaf) {
      const trunkHeight = tree.height * 0.36
      const r = tree.radius
      addCanopy(
        tree,
        tree.baseY + trunkHeight + r * 1.12,
        r,
        r * 1.22,
        r,
        0,
        0,
        0,
      )
      const angle = tree.colorSeed * Math.PI * 2
      const offset = r * 0.48
      addCanopy(
        tree,
        tree.baseY + trunkHeight + r * 0.92,
        r * 0.68,
        r * 0.8,
        r * 0.68,
        Math.cos(angle) * offset,
        Math.sin(angle) * offset,
        0.37,
      )
    }
    for (const tree of shrubs) {
      const r = tree.radius
      addCanopy(
        tree,
        tree.baseY + r * 0.72,
        r,
        r * 0.7,
        r,
        0,
        0,
        0,
      )
    }
    canopy.instanceMatrix.needsUpdate = true
    if (canopy.instanceColor) canopy.instanceColor.needsUpdate = true
    canopy.castShadow = true
    canopy.receiveShadow = true
    meshes.push(canopy)
  }

  if (conifers.length > 0) {
    const coniferColors = palette.treeConifer.map((value) => new Color(value))
    const geometry = track(new ConeGeometry(1, 1, 7, 1))
    const material = track(
      new MeshLambertMaterial({ color: 0xffffff, flatShading: true }),
    )
    const conifer = new InstancedMesh(geometry, material, conifers.length)
    conifer.name = 'tree-conifers'
    conifers.forEach((tree, index) => {
      const trunkHeight = tree.height * 0.24
      const coneHeight = tree.height * 0.84
      const r = tree.height * 0.27
      applyMatrix(
        tree,
        tree.baseY + trunkHeight + coneHeight / 2 - 0.2,
        r,
        coneHeight,
        r,
      )
      conifer.setMatrixAt(index, dummy.matrix)
      const color = coniferColors[
        Math.floor(tree.colorSeed * coniferColors.length) % coniferColors.length
      ]
      conifer.setColorAt(index, shade(color, 0.14, tree.colorSeed))
    })
    conifer.instanceMatrix.needsUpdate = true
    if (conifer.instanceColor) conifer.instanceColor.needsUpdate = true
    conifer.castShadow = true
    conifer.receiveShadow = true
    meshes.push(conifer)
  }

  return { meshes, trees: descriptors.length }
}

// ── Vehículos, alumbrado y señalización ───────────────────────────────────

function appendCar(
  target: ColoredMesh,
  center: LocalPoint,
  heading: LocalPoint,
  baseY: number,
  bodyColor: Color,
  palette: ManeuverPalette,
): void {
  const rightNormal = { x: heading.y, y: -heading.x }
  const glass = new Color(palette.vehicleGlass)
  const tire = new Color(palette.vehicleTire)
  // Carrocería.
  appendOrientedBox(
    target,
    center,
    rightNormal,
    heading,
    0.9,
    2.1,
    baseY + 0.34,
    baseY + 0.98,
    brighten(bodyColor, 1.05),
    shade(bodyColor, 0.14, 0.36),
    shade(bodyColor, 0.12, 0.62),
  )
  // Cabina con vidrios.
  const cabinCenter = {
    x: center.x - heading.x * 0.2,
    y: center.y - heading.y * 0.2,
  }
  appendOrientedBox(
    target,
    cabinCenter,
    rightNormal,
    heading,
    0.74,
    1.05,
    baseY + 0.96,
    baseY + 1.48,
    glass,
    glass,
  )
  // Techo pintado.
  appendOrientedBox(
    target,
    cabinCenter,
    rightNormal,
    heading,
    0.72,
    0.9,
    baseY + 1.47,
    baseY + 1.54,
    bodyColor,
    bodyColor,
  )
  // Ruedas.
  for (const side of [-1, 1]) {
    for (const front of [-1, 1]) {
      const wheelCenter = {
        x: center.x + rightNormal.x * side * 0.86 + heading.x * front * 1.25,
        y: center.y + rightNormal.y * side * 0.86 + heading.y * front * 1.25,
      }
      appendOrientedBox(
        target,
        wheelCenter,
        rightNormal,
        heading,
        0.14,
        0.36,
        baseY + 0.02,
        baseY + 0.66,
        tire,
        tire,
      )
    }
  }
}

function pointNearRoute(scene: PreparedManeuverScene, point: LocalPoint, margin: number): boolean {
  return (
    distanceToPolyline(point, scene.route.core) <
    scene.options.routeHalfWidthM + margin
  )
}

function buildVehiclesAndFurniture(
  scene: PreparedManeuverScene,
  palette: ManeuverPalette,
  infos: RoadInfo[],
  routeDeckApi: {
    deckTopAt: (point: LocalPoint, along: number) => number
    liftAt: (along: number) => number
    total: number
    ribbon: LocalPoint[]
  } | null,
  parts: {
    painted: ColoredMesh
    windows: ColoredMesh
  },
): { vehicles: number; lamps: number } {
  const { painted } = parts
  const vehicleColors = palette.vehicleColors.map((value) => new Color(value))
  let vehicles = 0
  let lamps = 0

  // Vehículos en vialidades superficiales cercanas a la escena.
  if (scene.options.includeVehicles && palette.terrainEnabled) {
    const candidates = infos
      .filter(
        (info) =>
          info.kind === 'road' &&
          !info.isElevated &&
          !info.road.closed &&
          info.total > 44 &&
          ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor'].includes(
            info.road.roadClass,
          ),
      )
      .map((info) => ({
        info,
        nearest: nearestAlongOnPolyline(info.points, scene.focus),
        seed: hash2(info.road.seed * 3.7, 1.9, 13),
      }))
      .filter(
        ({ info, nearest }) =>
          nearest.distance < info.halfWidth + 8 && info.road.roadClass !== 'minor',
      )
      .sort((a, b) => a.nearest.distance - b.nearest.distance)

    for (const candidate of candidates) {
      if (vehicles >= 9) break
      const { info, nearest } = candidate
      const laneCount = info.halfWidth > 5.5 ? 2 : 1
      for (let unit = 0; unit < laneCount; unit += 1) {
        if (vehicles >= 9) break
        const seed = hash2(info.road.seed + 1.3, unit * 2.1, 17)
        const away = (hash2(info.road.seed + 2.1, unit, 5) > 0.5 ? 1 : -1)
        const along =
          nearest.along +
          away * (info.halfWidth + 19 + seed * 26)
        const sample = sampleAtAlong(info.points, along)
        if (!sample) continue
        if (
          Math.hypot(
            sample.point.x - scene.focus.x,
            sample.point.y - scene.focus.y,
          ) < info.halfWidth + 15
        ) {
          continue
        }
        const side = hash2(info.road.seed + 2.7, unit, 7) > 0.5 ? 1 : -1
        const laneOffset = side * info.halfWidth * 0.42
        const normal = { x: -sample.tangent.y, y: sample.tangent.x }
        const center = {
          x: sample.point.x + normal.x * laneOffset,
          y: sample.point.y + normal.y * laneOffset,
        }
        if (pointNearRoute(scene, center, 2.2)) continue
        const heading =
          side < 0
            ? sample.tangent
            : { x: -sample.tangent.x, y: -sample.tangent.y }
        const baseY = sampleLocalTerrain(scene.terrain, center) + ROAD_TOP_OFFSET + 0.015
        const bodyColor =
          vehicleColors[
            Math.floor(seed * vehicleColors.length) % vehicleColors.length
          ]
        appendCar(painted, center, heading, baseY, bodyColor, palette)
        vehicles += 1
      }
    }
  }

  // Vehículos sobre el tablero del puente, fuera de la ruta ámbar.
  if (
    scene.options.includeVehicles &&
    palette.terrainEnabled &&
    routeDeckApi &&
    routeDeckApi.total > 50
  ) {
    const seedBase = 0.37
    const placements = [
      { fraction: 0.34, side: -1 },
      { fraction: 0.62, side: 1 },
    ]
    for (let index = 0; index < placements.length; index += 1) {
      const placement = placements[index]
      const along = routeDeckApi.total * placement.fraction
      const sample = sampleAtAlong(routeDeckApi.ribbon, along)
      if (!sample) continue
      const normal = { x: -sample.tangent.y, y: sample.tangent.x }
      const laneOffset = placement.side * 3.9
      const center = {
        x: sample.point.x + normal.x * laneOffset,
        y: sample.point.y + normal.y * laneOffset,
      }
      const baseY =
        routeDeckApi.deckTopAt(sample.point, along) + 0.02
      const heading =
        placement.side < 0
          ? sample.tangent
          : { x: -sample.tangent.x, y: -sample.tangent.y }
      const color =
        vehicleColors[
          Math.floor(hash2(seedBase, index, 19) * vehicleColors.length) %
            vehicleColors.length
        ]
      appendCar(painted, center, heading, baseY, color, palette)
      vehicles += 1
    }
  }

  // Alumbrado público en vialidades principales superficiales.
  if (
    scene.options.includeStreetFurniture &&
    palette.terrainEnabled &&
    scene.kind === 'bridge'
  ) {
    const lampPole = new Color(palette.lampPole)
    const lampLight = new Color(palette.lampLight)
    const lampCandidates = infos
      .filter(
        (info) =>
          info.kind === 'road' &&
          !info.isElevated &&
          !info.road.closed &&
          info.total > 30 &&
          ['primary', 'secondary', 'tertiary'].includes(info.road.roadClass),
      )
      .sort((a, b) => a.road.seed - b.road.seed)
    for (const info of lampCandidates) {
      if (lamps >= 46) break
      const spacing = 27
      const samples = samplePolylineByDistance(info.points, spacing, 8, 6)
      let toggle = info.road.seed % 2 === 0 ? 1 : -1
      for (const sample of samples) {
        if (lamps >= 46) break
        const normal = { x: -sample.tangent.y, y: sample.tangent.x }
        const lateral = info.halfWidth + 2.0
        const base = {
          x: sample.point.x + normal.x * lateral * toggle,
          y: sample.point.y + normal.y * lateral * toggle,
        }
        // No colocar postes sobre el corredor de la ruta.
        if (pointNearRoute(scene, base, 1.8)) {
          toggle *= -1
          continue
        }
        const baseY =
          sampleLocalTerrain(scene.terrain, base) + ROAD_TOP_OFFSET + 0.16
        const poleHeight = 7.3
        appendOrientedBox(
          painted,
          base,
          sample.tangent,
          normal,
          0.075,
          0.075,
          baseY,
          baseY + poleHeight,
          lampPole,
          shade(lampPole, 0.08, 0.4),
        )
        // Brazo hacia la calzada.
        const armCenter = {
          x: base.x - normal.x * toggle * 1.35,
          y: base.y - normal.y * toggle * 1.35,
        }
        appendOrientedBox(
          painted,
          armCenter,
          normal,
          sample.tangent,
          1.35,
          0.055,
          baseY + poleHeight - 0.18,
          baseY + poleHeight - 0.04,
          lampPole,
          shade(lampPole, 0.08, 0.4),
        )
        // Luminaria.
        const lampCenter = {
          x: base.x - normal.x * toggle * 2.55,
          y: base.y - normal.y * toggle * 2.55,
        }
        appendOrientedBox(
          painted,
          lampCenter,
          normal,
          sample.tangent,
          0.42,
          0.17,
          baseY + poleHeight - 0.3,
          baseY + poleHeight - 0.17,
          lampLight,
          shade(lampPole, 0.08, 0.5),
        )
        lamps += 1
        toggle *= -1
      }
    }
  }
  return { vehicles, lamps }
}

function appendSignGantry(
  concrete: ColoredMesh,
  painted: ColoredMesh,
  _scene: PreparedManeuverScene,
  palette: ManeuverPalette,
  ribbon: LocalPoint[],
  deckTopAt: (point: LocalPoint, along: number) => number,
  total: number,
  halfWidth: number,
): void {
  if (total < 70) return
  const along = total * 0.58
  const sample = sampleAtAlong(ribbon, along)
  if (!sample) return
  const { point, tangent } = sample
  const normal = { x: -tangent.y, y: tangent.x }
  const deckY = deckTopAt(point, along)
  const steel = new Color(palette.steel)
  const green = new Color(palette.signGreen)
  const white = new Color(palette.signWhite)

  for (const side of [-1, 1]) {
    const post = {
      x: point.x + normal.x * (halfWidth - 0.25) * side,
      y: point.y + normal.y * (halfWidth - 0.25) * side,
    }
    appendOrientedBox(
      concrete,
      post,
      normal,
      tangent,
      0.11,
      0.11,
      deckY,
      deckY + 6.35,
      brighten(steel, 1.05),
      shade(steel, 0.08, 0.42),
    )
  }
  // Viga superior.
  appendOrientedBox(
    concrete,
    point,
    normal,
    tangent,
    halfWidth - 0.25,
    0.12,
    deckY + 5.95,
    deckY + 6.3,
    brighten(steel, 1.05),
    shade(steel, 0.08, 0.45),
  )
  // Dos paneles verdes.
  for (const side of [-1, 1]) {
    const panelCenter = {
      x: point.x + normal.x * 3.05 * side - tangent.x * 0.16,
      y: point.y + normal.y * 3.05 * side - tangent.y * 0.16,
    }
    appendOrientedBox(
      painted,
      panelCenter,
      normal,
      tangent,
      2.55,
      0.055,
      deckY + 4.2,
      deckY + 5.85,
      green,
      shade(green, 0.08, 0.55),
    )
    // Barras blancas que sugieren texto de destino.
    for (let line = 0; line < 3; line += 1) {
      const lineCenter = {
        x: panelCenter.x - tangent.x * 0.07 + normal.x * side * (line === 0 ? -0.45 : -0.1),
        y: panelCenter.y - tangent.y * 0.07 + normal.y * side * (line === 0 ? -0.45 : -0.1),
      }
      appendOrientedBox(
        painted,
        lineCenter,
        normal,
        tangent,
        line === 0 ? 1.25 : line === 1 ? 1.65 : 0.95,
        0.02,
        deckY + (line === 0 ? 5.26 : line === 1 ? 4.9 : 4.54),
        deckY + (line === 0 ? 5.46 : line === 1 ? 5.1 : 4.74),
        white,
        white,
      )
    }
  }
}

// ── Cámara y composición ──────────────────────────────────────────────────

function resolveCameraMode(
  scene: PreparedManeuverScene,
  palette: ManeuverPalette,
): 'ortho' | 'perspective' {
  const requested = scene.options.camera
  if (requested === 'ortho' || requested === 'perspective') return requested
  if (palette.daylight && (scene.kind === 'bridge' || scene.kind === 'tunnel')) {
    return 'perspective'
  }
  return 'ortho'
}

function defaultTilt(
  kind: ManeuverSceneGeometry['kind'],
  cameraMode: 'ortho' | 'perspective',
  override?: number,
): number {
  if (override !== undefined) return override
  if (cameraMode === 'perspective') return 68
  if (kind === 'bridge' || kind === 'tunnel') return 58
  if (kind === 'roundabout') return 46
  return 52
}

function fitOrthographicCamera(
  scene: PreparedManeuverScene,
  tiltDeg: number,
  aspect: number,
): { camera: OrthographicCamera; focusWorld: Vector3 } {
  const tilt = (tiltDeg * Math.PI) / 180
  const focusY = sampleLocalTerrain(scene.terrain, scene.focus) + 0.5
  const focusWorld = new Vector3(scene.focus.x, focusY, -scene.focus.y)
  const camera = new OrthographicCamera(-aspect, aspect, 1, -1, 1, 3000)
  const distance = 900
  camera.position.set(
    focusWorld.x,
    focusWorld.y + Math.cos(tilt) * distance,
    focusWorld.z + Math.sin(tilt) * distance,
  )
  camera.up.set(0, 1, 0)
  camera.lookAt(focusWorld)
  camera.updateMatrixWorld()
  camera.updateProjectionMatrix()

  let minX = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  const point = new Vector3()
  for (const framePoint of scene.framePoints) {
    const y = sampleLocalTerrain(scene.terrain, framePoint) + 0.5
    point.set(framePoint.x, y, -framePoint.y)
    point.applyMatrix4(camera.matrixWorldInverse)
    minX = Math.min(minX, point.x)
    maxX = Math.max(maxX, point.x)
    minY = Math.min(minY, point.y)
    maxY = Math.max(maxY, point.y)
  }
  const centerX = (minX + maxX) / 2
  const centerY = (minY + maxY) / 2
  const spanX = Math.max(8, maxX - minX)
  const spanY = Math.max(8, maxY - minY)
  const padX = 0.075
  const padY = 0.075
  const neededWidth = spanX / (1 - padX * 2)
  const neededHeight = spanY / (1 - padY * 2)
  const viewHeight = Math.max(neededHeight, neededWidth / aspect)
  const viewWidth = viewHeight * aspect
  camera.left = centerX - viewWidth / 2
  camera.right = centerX + viewWidth / 2
  camera.top = centerY + viewHeight / 2
  camera.bottom = centerY - viewHeight / 2
  camera.near = 1
  camera.far = 3200
  camera.updateProjectionMatrix()
  return { camera, focusWorld }
}

function fitPerspectiveCamera(
  scene: PreparedManeuverScene,
  tiltDeg: number,
  fovDeg: number,
  aspect: number,
): { camera: PerspectiveCamera; focusWorld: Vector3; distance: number } {
  const tilt = (tiltDeg * Math.PI) / 180
  const fov = (fovDeg * Math.PI) / 180
  const tanHalf = Math.tan(fov / 2)
  // tilt = inclinación desde la vertical (0 = cenital, 90 = horizontal).
  const forward = new Vector3(0, -Math.cos(tilt), -Math.sin(tilt))
  const right = new Vector3(1, 0, 0)
  const up = new Vector3(0, Math.sin(tilt), -Math.cos(tilt))
  const focusY = sampleLocalTerrain(scene.terrain, scene.focus)
  const focusWorld = new Vector3(scene.focus.x, focusY, -scene.focus.y)
  const relative: Array<{ h: number; v: number; d: number }> = []
  for (const framePoint of scene.framePoints) {
    const y = sampleLocalTerrain(scene.terrain, framePoint) + 0.8
    const p = new Vector3(framePoint.x, y, -framePoint.y).sub(focusWorld)
    relative.push({ h: p.dot(right), v: p.dot(up), d: p.dot(forward) })
  }
  const hMin = Math.min(...relative.map((item) => item.h))
  const hMax = Math.max(...relative.map((item) => item.h))
  const vMin = Math.min(...relative.map((item) => item.v))
  const vMax = Math.max(...relative.map((item) => item.v))
  const centerH = (hMin + hMax) / 2
  const centerV = (vMin + vMax) / 2
  let target = focusWorld
    .clone()
    .addScaledVector(right, centerH)
    .addScaledVector(up, centerV)
  const pad = 0.085
  const fitScale = 1 - pad * 2
  let distance = 100
  for (let iteration = 0; iteration < 4; iteration += 1) {
    distance = 10
    for (const item of relative) {
      const h = item.h - centerH
      const v = item.v - centerV
      const neededH = Math.abs(h) / (fitScale * tanHalf * aspect) - item.d
      const neededV = Math.abs(v) / fitScale / tanHalf - item.d
      distance = Math.max(distance, neededH, neededV)
    }
    distance = Math.max(20, distance)
    const camera = new PerspectiveCamera(
      fovDeg,
      aspect,
      Math.max(0.5, distance * 0.04),
      Math.max(3200, distance * 18),
    )
    camera.position.copy(target).addScaledVector(forward, -distance)
    camera.up.set(0, 1, 0)
    camera.lookAt(target)
    camera.updateMatrixWorld()
    camera.updateProjectionMatrix()
    let minX = Number.POSITIVE_INFINITY
    let maxX = Number.NEGATIVE_INFINITY
    let minY = Number.POSITIVE_INFINITY
    let maxY = Number.NEGATIVE_INFINITY
    const projected = new Vector3()
    for (const framePoint of scene.framePoints) {
      const y = sampleLocalTerrain(scene.terrain, framePoint) + 0.8
      projected.set(framePoint.x, y, -framePoint.y).project(camera)
      minX = Math.min(minX, projected.x)
      maxX = Math.max(maxX, projected.x)
      minY = Math.min(minY, projected.y)
      maxY = Math.max(maxY, projected.y)
    }
    const centerX = (minX + maxX) / 2
    const centerY = (minY + maxY) / 2
    const halfWidth = distance * tanHalf * aspect
    const halfHeight = distance * tanHalf
    target = target
      .clone()
      .addScaledVector(right, centerX * halfWidth)
      .addScaledVector(up, centerY * halfHeight)
  }
  const camera = new PerspectiveCamera(
    fovDeg,
    aspect,
    Math.max(0.5, distance * 0.04),
    Math.max(3600, distance * 20),
  )
  camera.position.copy(target).addScaledVector(forward, -distance)
  camera.up.set(0, 1, 0)
  camera.lookAt(target)
  camera.updateMatrixWorld()
  camera.updateProjectionMatrix()
  return { camera, focusWorld, distance }
}

// ── Construcción de la escena Three ───────────────────────────────────────

type BuiltScene = {
  root: Scene
  meshes: Mesh[]
  triangles: number
  trees: number
  camera: OrthographicCamera | PerspectiveCamera
  cameraMode: 'ortho' | 'perspective'
  focusWorld: Vector3
  cameraDistance: number
  routePath: ManeuverRouteProjection[]
  glare?: Mesh
}

function createSceneObjects(
  scene: PreparedManeuverScene,
  palette: ManeuverPalette,
  textures: ManeuverTextures | null,
  aspect: number,
  tiltDeg: number,
): BuiltScene {
  const disposables: Array<{ dispose: () => void }> = []
  const root = new Scene()
  const meshes: Mesh[] = []
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item)
    return item
  }
  const addMesh = (
    geometry: BufferGeometry,
    material: Material,
    options: {
      name: string
      castShadow?: boolean
      receiveShadow?: boolean
      renderOrder?: number
    },
  ): Mesh => {
    track(geometry)
    track(material)
    const mesh = new Mesh(geometry, material)
    mesh.name = options.name
    mesh.castShadow = options.castShadow ?? false
    mesh.receiveShadow = options.receiveShadow ?? false
    if (options.renderOrder !== undefined) mesh.renderOrder = options.renderOrder
    root.add(mesh)
    meshes.push(mesh)
    return mesh
  }

  const cameraMode = resolveCameraMode(scene, palette)
  const fov = scene.options.fovDeg
  let camera: OrthographicCamera | PerspectiveCamera
  let focusWorld: Vector3
  let cameraDistance = 900
  if (cameraMode === 'perspective') {
    const fitted = fitPerspectiveCamera(scene, tiltDeg, fov, aspect)
    camera = fitted.camera
    focusWorld = fitted.focusWorld
    cameraDistance = fitted.distance
  } else {
    const fitted = fitOrthographicCamera(scene, tiltDeg, aspect)
    camera = fitted.camera
    focusWorld = fitted.focusWorld
  }

  // Cielo (solo tema diurno) y fondo.
  const backgroundColor = new Color(palette.background)
  root.background = backgroundColor
  if (palette.daylight) {
    if (textures?.sky) {
      const skyGeometry = track(new SphereGeometry(2600, 32, 20))
      const skyMaterial = track(
        new MeshBasicMaterial({
          map: textures.sky,
          side: BackSide,
          depthWrite: false,
          fog: false,
          toneMapped: false,
        }),
      )
      const sky = new Mesh(skyGeometry, skyMaterial)
      sky.name = 'sky'
      sky.position.copy(focusWorld)
      sky.renderOrder = -10
      root.add(sky)
      meshes.push(sky)
    }
    if (cameraMode === 'perspective') {
      root.fog = new Fog(
        new Color(palette.fog),
        cameraDistance * 0.62,
        cameraDistance * 2.75,
      )
    }
  }

  // ── Terreno ──
  const terrainObject = createTerrainObject(scene, palette, textures, track)
  root.add(terrainObject.mesh)
  meshes.push(terrainObject.mesh)

  // Planeta base lejano (fondo de horizonte) y receptor de sombras.
  const backdropGeometry = new PlaneGeometry(3200, 3200)
  backdropGeometry.rotateX(-Math.PI / 2)
  const backdropY = scene.terrain.minHeight - 1.1
  const backdropMaterial = new MeshStandardMaterial({
    color: new Color(palette.terrainBackdrop),
    roughness: 1,
    metalness: 0,
  })
  const backdrop = addMesh(backdropGeometry, backdropMaterial, {
    name: 'horizon-ground',
    receiveShadow: false,
  })
  backdrop.position.set(focusWorld.x, backdropY, focusWorld.z)
  if (textures?.ground && palette.textured) {
    const uv = backdrop.geometry.getAttribute('uv')
    if (uv) {
      const array = uv.array as Float32Array
      for (let index = 0; index < array.length; index += 1) array[index] *= 150
      uv.needsUpdate = true
    }
    backdropMaterial.map = textures.ground
  }
  if (cameraMode === 'perspective' && palette.fog) {
    root.fog = new Fog(
      new Color(palette.fog),
      cameraDistance * 0.6,
      cameraDistance * 2.7,
    )
  }

  const terrainRange = Math.max(
    1,
    scene.terrain.maxHeight - scene.terrain.minHeight,
  )
  // Si el terreno no tiene relieve, el plano base queda justo debajo.
  if (terrainRange < 0.5) {
    backdrop.position.y = -0.4
  }

  // ── Colecciones de geometría ──
  const roadSurfaces = createColoredMesh()
  const concrete = createColoredMesh()
  const painted = createColoredMesh()
  const steelColored = createColoredMesh()
  const whiteMarkings: number[] = []
  const yellowMarkings: number[] = []
  const steelMarkings: number[] = []
  const buildingTops = createColoredMesh()
  const buildingSides = createColoredMesh()
  const windows = createColoredMesh()

  // ── Agua ──
  const waterPositions: number[] = []
  const waterUvs: number[] = []
  const waterVertices: number[] = []
  for (const area of scene.areas) {
    if (area.kind !== 'water') continue
    const level = area.waterLevel ?? -0.45
    const mesh = buildFlatPolygonMeshData(area.rings, level)
    for (let vertex = 0; vertex < mesh.positions.length / 3; vertex += 1) {
      waterPositions.push(
        mesh.positions[vertex * 3],
        mesh.positions[vertex * 3 + 1],
        mesh.positions[vertex * 3 + 2],
      )
      const uv = mesh.uvs
      waterUvs.push(
        (uv?.[vertex * 2] ?? 0) * 1.15,
        (uv?.[vertex * 2 + 1] ?? 0) * 1.15,
      )
    }
    waterVertices.push(mesh.positions.length / 3)
  }
  if (waterPositions.length > 0) {
    const geometry = new BufferGeometry()
    geometry.setAttribute(
      'position',
      new BufferAttribute(new Float32Array(waterPositions), 3),
    )
    geometry.setAttribute(
      'uv',
      new BufferAttribute(new Float32Array(waterUvs), 2),
    )
    geometry.computeVertexNormals()
    const material = new MeshStandardMaterial({
      color: new Color(palette.water),
      map: palette.textured ? textures?.water ?? null : null,
      roughness: 0.2,
      metalness: 0.12,
      side: DoubleSide,
      emissive: new Color(palette.waterDeep),
      emissiveIntensity: palette.daylight ? 0.04 : 0.2,
    })
    addMesh(geometry, material, {
      name: 'water',
      receiveShadow: true,
    })
  }
  if (waterPositions.length > 0) {
    // Las UV del canvas de agua ya traen variación; une riberas con agua.
  }

  // Ríos y arroyos.
  const waterFeatures: MeshData[] = []
  for (const waterway of scene.waterways) {
    const width = Math.max(
      0.6,
      waterway.waterClass === 'river'
        ? 2.8
        : waterway.waterClass === 'canal'
          ? 2.1
          : waterway.waterClass === 'stream'
            ? 1.15
            : 0.75,
    )
    const ribbon = buildDrapedRibbonMeshData(waterway.points, {
      halfWidth: width,
      heightAt: (point) => sampleLocalTerrain(scene.terrain, point) - 0.06,
      thickness: 0.08,
      uvScale: 4,
    })
    waterFeatures.push(ribbon.top)
  }
  if (waterFeatures.length > 0) {
    const merged = mergeMeshData(...waterFeatures)
    const material = new MeshStandardMaterial({
      color: new Color(palette.water),
      roughness: 0.22,
      metalness: 0.1,
      side: DoubleSide,
      emissive: new Color(palette.waterDeep),
      emissiveIntensity: palette.daylight ? 0.04 : 0.2,
    })
    addMesh(toBufferGeometry(merged), material, {
      name: 'waterways',
      receiveShadow: true,
    })
  }

  // ── Vialidades ──
  const infos = scene.roads.map((road) => createRoadInfo(road, scene))
  const concreteTint = new Color(palette.roadCurbTop)
  const concreteSide = new Color(palette.roadCurbSide)
  const roadTopBase = new Color(palette.roadTop)
  const roadTopAlt = new Color(palette.roadTopAlt)
  const roadUnpaved = new Color(palette.roadUnpaved)
  const roadSideBase = new Color(palette.roadSide)
  const pathBase = new Color(palette.pathTop)
  const barrierTop = new Color(palette.bridgeBarrierTop)
  const barrierSide = new Color(palette.bridgeBarrierSide)
  const bridgeDeckSide = new Color(palette.bridgeDeckSide)
  const railBallast = new Color(palette.railBallast)
  const railSleeper = new Color(palette.railSleeper)
  const steelBase = new Color(palette.steel)
  const sleeperPositions: number[] = []

  for (const info of infos) {
    const { road, points, halfWidth, kind, isElevated } = info
    if (info.total < 1) continue
    const seed = (road.seed * 0.173) % 1
    const closed = road.closed

    if (kind === 'rail') {
      const ballast = buildDrapedRibbonMeshData(points, {
        halfWidth: 2.35,
        heightAt: (point, along) =>
          sampleLocalTerrain(scene.terrain, point) + 0.2 + info.liftAt(along),
        thickness: 0.42,
        closed,
        uvScale: 3,
        sideUvScale: 2,
      })
      appendColored(roadSurfaces, ballast.top, shade(railBallast, 0.05, seed))
      appendColored(concrete, ballast.sides, shade(railBallast, 0.1, 0.35))
      // Traviesas perpendiculares.
      const sleeperHeight = (point: LocalPoint) =>
        sampleLocalTerrain(scene.terrain, point) + 0.235 + info.liftAt(nearestAlongOnPolyline(points, point).along)
      for (const sample of samplePolylineByDistance(points, 0.92, 2, 2)) {
        const normal = { x: -sample.tangent.y, y: sample.tangent.x }
        const corners: LocalPoint[] = [
          { x: sample.point.x + normal.x * 1.05 - sample.tangent.x * 0.13, y: sample.point.y + normal.y * 1.05 - sample.tangent.y * 0.13 },
          { x: sample.point.x - normal.x * 1.05 - sample.tangent.x * 0.13, y: sample.point.y - normal.y * 1.05 - sample.tangent.y * 0.13 },
          { x: sample.point.x - normal.x * 1.05 + sample.tangent.x * 0.13, y: sample.point.y - normal.y * 1.05 + sample.tangent.y * 0.13 },
          { x: sample.point.x + normal.x * 1.05 + sample.tangent.x * 0.13, y: sample.point.y + normal.y * 1.05 + sample.tangent.y * 0.13 },
        ]
        const quad = buildFlatPolygonMeshData([corners], 0)
        for (let vertex = 0; vertex < quad.positions.length; vertex += 3) {
          quad.positions[vertex + 1] = sleeperHeight({
            x: quad.positions[vertex],
            y: -quad.positions[vertex + 2],
          })
        }
        sleeperPositions.push(...quad.positions)
      }
      // Rieles.
      for (const offset of [-0.74, 0.74]) {
        const rail = solidPolylineQuads(points, {
          offset,
          halfWidth: 0.065,
          height: (point) =>
            sampleLocalTerrain(scene.terrain, point) + 0.32 + info.liftAt(nearestAlongOnPolyline(points, point).along),
          closed,
        })
        steelMarkings.push(...rail.positions)
      }
      continue
    }

    if (kind === 'path' || kind === 'track') {
      const ribbon = buildDrapedRibbonMeshData(points, {
        halfWidth,
        heightAt: (point, along) =>
          sampleLocalTerrain(scene.terrain, point) +
          (kind === 'path' ? 0.16 : 0.2) +
          info.liftAt(along),
        thickness: 0.3,
        closed,
        uvScale: 4,
        sideUvScale: 2.5,
      })
      const color =
        kind === 'track' || road.surface === 'unpaved'
          ? shade(roadUnpaved, 0.06, seed)
          : shade(pathBase, 0.05, seed)
      appendColored(roadSurfaces, ribbon.top, color)
      appendColored(concrete, ribbon.sides, shade(color, 0.35, 0.3))
      continue
    }

    // Banqueta/guarnición en vialidades superficiales.
    if (!isElevated) {
      const sidewalkWidth =
        road.roadClass === 'primary' || road.roadClass === 'secondary'
          ? 1.85
          : road.roadClass === 'tertiary'
            ? 1.55
            : road.roadClass === 'minor'
              ? 1.25
              : road.roadClass === 'service'
                ? 0.55
                : 0
      if (sidewalkWidth > 0.4) {
        const sidewalkEdges = offsetPolyline(
          points,
          halfWidth + sidewalkWidth / 2,
          closed,
        )
        for (const edge of [sidewalkEdges.left, sidewalkEdges.right]) {
          if (edge.length < 2) continue
          const sidewalk = buildDrapedRibbonMeshData(edge, {
            halfWidth: sidewalkWidth / 2,
            heightAt: (point) =>
              sampleLocalTerrain(scene.terrain, point) + ROAD_TOP_OFFSET + 0.14,
            thickness: 0.52,
            closed,
            uvScale: 3,
            sideUvScale: 2,
          })
          appendColored(
            concrete,
            sidewalk.top,
            shade(concreteTint, 0.05, ((road.seed + 0.5) * 0.173) % 1),
          )
          appendColoredGradientY(
            concrete,
            sidewalk.sides,
            concreteSide,
            ROAD_TOP_OFFSET - 0.38,
            ROAD_TOP_OFFSET + 0.14,
            0.72,
          )
        }
      }
    }

    // Tablero / calzada.
    const thickness = isElevated ? BRIDGE_DECK_THICKNESS : ROAD_THICKNESS
    const ribbon = buildDrapedRibbonMeshData(points, {
      halfWidth,
      heightAt: (point, along) =>
        sampleLocalTerrain(scene.terrain, point) +
        ROAD_TOP_OFFSET +
        info.liftAt(along),
      thickness,
      closed,
      uvScale: 4,
      sideUvScale: 3,
    })
    const unpaved = road.surface === 'unpaved'
    const topColor = unpaved
      ? shade(roadUnpaved, 0.06, seed)
      : road.roadClass === 'service'
        ? shade(roadTopAlt, 0.05, seed)
        : shade(roadTopBase, 0.05, seed)
    // En tableros elevados la calzada también es asfalto; el canto es concreto.
    appendColored(
      roadSurfaces,
      ribbon.top,
      isElevated ? shade(new Color(palette.bridgeDeckTop), 0.04, seed) : topColor,
    )
    if (isElevated) {
      // Costados del tablero en concreto con gradiente.
      appendColoredGradientY(
        concrete,
        ribbon.sides,
        bridgeDeckSide,
        ROAD_TOP_OFFSET - thickness,
        ROAD_TOP_OFFSET,
        0.74,
        0.94,
      )
    } else {
      appendColoredGradientY(
        concrete,
        ribbon.sides,
        shade(roadSideBase, 0.05, seed),
        0.02,
        ROAD_TOP_OFFSET,
        0.76,
      )
    }

    addRoadMarkings(info, scene, palette, whiteMarkings, yellowMarkings)

    if (isElevated) {
      // Barreras, barandal metálico y pilas.
      const edges = offsetPolyline(points, halfWidth - 0.36, closed)
      for (const edge of [edges.left, edges.right]) {
        if (edge.length < 2) continue
        const barrier = buildDrapedRibbonMeshData(edge, {
          halfWidth: 0.24,
          heightAt: (point, along) =>
            sampleLocalTerrain(scene.terrain, point) +
            ROAD_TOP_OFFSET +
            info.liftAt(along) +
            0.9,
          thickness: 1.0,
          closed,
          uvScale: 3,
          sideUvScale: 2,
        })
        appendColored(concrete, barrier.top, barrierTop)
        appendColoredGradientY(
          concrete,
          barrier.sides,
          barrierSide,
          ROAD_TOP_OFFSET,
          ROAD_TOP_OFFSET + 0.9,
          0.76,
        )
        const rail = solidPolylineQuads(edge, {
          halfWidth: 0.06,
          height: (point) =>
            sampleLocalTerrain(scene.terrain, point) +
            ROAD_TOP_OFFSET +
            info.liftAt(nearestAlongOnPolyline(points, point).along) +
            0.96,
          closed,
        })
        steelMarkings.push(...rail.positions)
        for (const post of samplePolylineByDistance(edge, 2.75, 1.1, 1.1)) {
          const along = nearestAlongOnPolyline(points, post.point).along
          const baseY =
            sampleLocalTerrain(scene.terrain, post.point) +
            ROAD_TOP_OFFSET +
            info.liftAt(along) +
            0.9
          appendOrientedBox(
            steelColored,
            post.point,
            post.tangent,
            { x: -post.tangent.y, y: post.tangent.x },
            0.055,
            0.055,
            baseY,
            baseY + 0.48,
            brighten(steelBase, 1.06),
            shade(steelBase, 0.08, 0.38),
          )
        }
      }
      // Pilas.
      const supportSamples = samplePolylineByDistance(
        points,
        21,
        Math.min(10, info.total * 0.22),
        Math.min(10, info.total * 0.22),
      )
      supportSamples.forEach((sample, index) => {
        const deckBottomY = info.surfaceAt(sample.along) - thickness
        appendViaductPier(
          concrete,
          scene.terrain,
          sample.point,
          sample.tangent,
          halfWidth,
          deckBottomY,
          palette,
          (index + road.seed * 0.37) % 1,
        )
      })
    }
  }

  // Cruces peatonales, líneas de alto y flechas en la intersección.
  const whiteWithExtras = whiteMarkings
  appendCrosswalksAndArrows(infos, scene, whiteWithExtras)

  // ── Ruta ámbar y estructuras de puente ──
  const ribbon = scene.route.ribbon
  const routeCumulative = cumulativeDistances(ribbon)
  const routeTotal = routeCumulative[routeCumulative.length - 1] ?? 0
  const isBridgeRoute = scene.kind === 'bridge'
  const routeRamp = Math.min(32, Math.max(12, routeTotal * 0.23))
  const routeLiftAt = (along: number): number => {
    if (!isBridgeRoute || routeTotal <= 12) return 0
    const start = smoothstep01(along / routeRamp)
    const end = smoothstep01((routeTotal - along) / routeRamp)
    return BRIDGE_LIFT * Math.min(start, end)
  }
  const routeSurfaceAt = (
    point: LocalPoint,
    along: number,
    offset = ROUTE_TOP_OFFSET,
  ): number =>
    sampleLocalTerrain(scene.terrain, point) + offset + routeLiftAt(along)
  const deckTopAt = (point: LocalPoint, along: number): number =>
    routeSurfaceAt(point, along, ROAD_TOP_OFFSET)
  const routeNearestAlong = (point: LocalPoint): number =>
    nearestAlongOnPolyline(ribbon, point).along
  const routeElevationAt = (point: LocalPoint, offset: number): number =>
    routeSurfaceAt(point, routeNearestAlong(point), offset)

  const deckHalfWidth = BRIDGE_DECK_HALF_WIDTH
  if (isBridgeRoute) {
    const deck = buildDrapedRibbonMeshData(ribbon, {
      halfWidth: deckHalfWidth,
      heightAt: (point, along) => deckTopAt(point, along),
      thickness: BRIDGE_DECK_THICKNESS,
      uvScale: 4,
      sideUvScale: 3,
    })
    appendColored(
      roadSurfaces,
      deck.top,
      shade(new Color(palette.bridgeDeckTop), 0.02, 0.55),
    )
    appendColoredGradientY(
      concrete,
      deck.sides,
      new Color(palette.bridgeDeckSide),
      ROAD_TOP_OFFSET - BRIDGE_DECK_THICKNESS,
      ROAD_TOP_OFFSET,
      0.7,
      0.95,
    )
    // Barreras del tablero y barandales.
    const edges = offsetPolyline(ribbon, deckHalfWidth - 0.36)
    for (const edge of [edges.left, edges.right]) {
      const barrier = buildDrapedRibbonMeshData(edge, {
        halfWidth: 0.24,
        heightAt: (point, along) =>
          deckTopAt(point, along) + 0.9,
        thickness: 1.0,
        uvScale: 3,
        sideUvScale: 2,
      })
      appendColored(concrete, barrier.top, barrierTop)
      appendColoredGradientY(
        concrete,
        barrier.sides,
        barrierSide,
        ROAD_TOP_OFFSET,
        ROAD_TOP_OFFSET + 0.9,
        0.76,
      )
      const rail = solidPolylineQuads(edge, {
        halfWidth: 0.065,
        height: (point) => routeElevationAt(point, ROAD_TOP_OFFSET) + 0.98,
      })
      steelMarkings.push(...rail.positions)
      for (const post of samplePolylineByDistance(edge, 2.6, 1.2, 1.2)) {
        const baseY = routeElevationAt(post.point, ROAD_TOP_OFFSET) + 0.9
        appendOrientedBox(
          steelColored,
          post.point,
          post.tangent,
          { x: -post.tangent.y, y: post.tangent.x },
          0.055,
          0.055,
          baseY,
          baseY + 0.5,
          brighten(steelBase, 1.06),
          shade(steelBase, 0.08, 0.38),
        )
      }
    }
    // Marcas viales del tablero (borde y carriles laterales).
    const deckMarkHeight = (point: LocalPoint) =>
      routeElevationAt(point, ROAD_TOP_OFFSET) + ROAD_MARKING_OFFSET + 0.005
    for (const inset of [1.08, -1.08]) {
      const edgeLine = solidPolylineQuads(ribbon, {
        offset: inset,
        halfWidth: 0.065,
        height: deckMarkHeight,
      })
      whiteMarkings.push(...edgeLine.positions)
    }
    for (const lane of [3.55, -3.55]) {
      const laneLine = dashedPolylineQuads(ribbon, {
        offset: lane,
        halfWidth: 0.085,
        dashLength: 3.1,
        gapLength: 4.5,
        height: deckMarkHeight,
      })
      whiteMarkings.push(...laneLine.positions)
    }
    // Pilas del viaducto.
    const supportSamples = samplePolylineByDistance(
      ribbon,
      22,
      Math.min(14, routeTotal * 0.2),
      Math.min(11, routeTotal * 0.18),
    )
    supportSamples.forEach((sample, index) => {
      const deckBottomY = deckTopAt(sample.point, sample.along) - BRIDGE_DECK_THICKNESS
      appendViaductPier(
        concrete,
        scene.terrain,
        sample.point,
        sample.tangent,
        deckHalfWidth,
        deckBottomY,
        palette,
        (index * 0.37 + 0.21) % 1,
      )
    })
    // Pórtico de señalización sobre el tablero.
    if (palette.terrainEnabled) {
      appendSignGantry(
        concrete,
        painted,
        scene,
        palette,
        ribbon,
        deckTopAt,
        routeTotal,
        deckHalfWidth,
      )
    }
  }

  // Cinta de ruta ámbar (con perfil variable en puentes).
  const routeRibbon = buildDrapedRibbonMeshData(ribbon, {
    halfWidth: scene.options.routeHalfWidthM,
    heightAt: (point, along) => routeSurfaceAt(point, along),
    thickness: ROUTE_THICKNESS,
    uvScale: 4,
    sideUvScale: 2.5,
  })
  const lastCore = scene.route.core[scene.route.core.length - 1]
  const arrowTopY =
    sampleLocalTerrain(scene.terrain, lastCore) +
    ROUTE_TOP_OFFSET +
    routeLiftAt(routeTotal)
  const arrowBottomY = arrowTopY - ROUTE_THICKNESS
  const arrowExtruded = buildExtrudedPolygonMeshData(
    [scene.route.arrow],
    arrowBottomY,
    ROUTE_THICKNESS + 0.02,
  )
  const routeTopMesh = mergeMeshData(routeRibbon.top, arrowExtruded.top)
  const routeSideMesh = mergeMeshData(routeRibbon.sides, arrowExtruded.sides)

  // Resplandor en capas.
  const glowLayers = palette.daylight
    ? ([
        [0.8, 0.2],
        [1.9, 0.1],
        [3.2, 0.045],
      ] as const)
    : ([
        [1.1, 0.16],
        [2.4, 0.09],
        [4.0, 0.045],
      ] as const)
  glowLayers.forEach(([extraWidth, opacity], layerIndex) => {
    const glow = buildDrapedRibbonMeshData(ribbon, {
      halfWidth: scene.options.routeHalfWidthM + extraWidth,
      heightAt: (point, along) =>
        routeSurfaceAt(point, along) - 0.07 - layerIndex * 0.002,
      thickness: 0.01,
    })
    addMesh(
      toBufferGeometry(glow.top),
      new MeshBasicMaterial({
        color: new Color(palette.routeGlow),
        transparent: true,
        opacity,
        depthWrite: false,
        side: DoubleSide,
        toneMapped: false,
      }),
      { name: 'route-glow', renderOrder: 2, receiveShadow: false },
    )
  })
  addMesh(
    toBufferGeometry(routeSideMesh),
    new MeshStandardMaterial({
      color: new Color(palette.routeSide),
      roughness: 0.72,
      metalness: 0,
      side: DoubleSide,
      flatShading: true,
    }),
    { name: 'route-sides', castShadow: true, receiveShadow: true },
  )
  addMesh(
    toBufferGeometry(routeTopMesh),
    new MeshStandardMaterial({
      color: new Color(palette.routeTop),
      roughness: 0.44,
      metalness: 0.05,
      emissive: new Color(palette.routeGlow),
      emissiveIntensity: palette.daylight ? 0.2 : 0.04,
      side: DoubleSide,
    }),
    { name: 'route-top', receiveShadow: false },
  )
  // Proyección de la ruta visible a la cámara 3D para superponer el vehículo.
  const routePath: ManeuverRouteProjection[] = []
  {
    const core = scene.route.core
    const coreStart = core[0]
    const coreEnd = core[core.length - 1]
    if (coreStart && coreEnd && routeTotal > 0.05) {
      const startAlong = nearestAlongOnPolyline(ribbon, coreStart).along
      const endAlong = nearestAlongOnPolyline(ribbon, coreEnd).along
      const span = endAlong - startAlong
      if (span > 0.05) {
        const startDistance = scene.route.startDistance
        const endDistance = scene.route.endDistance
        const steps = Math.max(2, Math.min(280, Math.ceil(span / 1.5)))
        for (let index = 0; index <= steps; index += 1) {
          const t = index / steps
          const sample = sampleAtAlong(
            ribbon,
            startAlong + span * t,
            routeCumulative,
          )
          if (!sample) continue
          const surfaceY =
            routeSurfaceAt(sample.point, sample.along) + 0.04
          const projected = new Vector3(
            sample.point.x,
            surfaceY,
            -sample.point.y,
          ).project(camera)
          if (
            !Number.isFinite(projected.x) ||
            !Number.isFinite(projected.y)
          ) {
            continue
          }
          routePath.push({
            distance:
              startDistance + (endDistance - startDistance) * t,
            u: projected.x * 0.5 + 0.5,
            v: -projected.y * 0.5 + 0.5,
          })
        }
      }
    }
  }

  // ── Edificios ──
  buildBuildings(scene, palette, { buildingTops, buildingSides, windows })

  // ── Materiales y mallas combinadas ──
  const textured = palette.textured && textures
  const roadMaterial = new MeshStandardMaterial({
    vertexColors: true,
    map: textured ? textures!.asphalt : null,
    roughness: 0.86,
    metalness: 0.02,
    side: DoubleSide,
  })
  if (roadSurfaces.positions.length > 0) {
    addMesh(toColoredBufferGeometry(roadSurfaces), roadMaterial, {
      name: 'road-surfaces',
      castShadow: true,
      receiveShadow: true,
    })
  }
  if (concrete.positions.length > 0) {
    addMesh(
      toColoredBufferGeometry(concrete),
      new MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.9,
        metalness: 0.02,
        side: DoubleSide,
      }),
      { name: 'concrete', castShadow: true, receiveShadow: true },
    )
  }
  if (sleeperPositions.length > 0) {
    addMesh(
      toBufferGeometry({ positions: sleeperPositions }),
      new MeshStandardMaterial({ color: railSleeper, roughness: 0.9 }),
      { name: 'rail-sleepers', receiveShadow: true },
    )
  }
  if (markWhite(whiteMarkings)) {
    addMesh(
      toBufferGeometry({ positions: whiteMarkings }),
      new MeshBasicMaterial({
        color: new Color(palette.laneMarking),
        transparent: true,
        opacity: 0.95,
        side: DoubleSide,
        depthWrite: false,
        toneMapped: false,
      }),
      { name: 'lane-markings', renderOrder: 4 },
    )
  }
  if (markWhite(yellowMarkings)) {
    addMesh(
      toBufferGeometry({ positions: yellowMarkings }),
      new MeshBasicMaterial({
        color: new Color(palette.centerMarking),
        transparent: true,
        opacity: 0.95,
        side: DoubleSide,
        depthWrite: false,
        toneMapped: false,
      }),
      { name: 'center-markings', renderOrder: 4 },
    )
  }
  if (markWhite(steelMarkings)) {
    addMesh(
      toBufferGeometry({ positions: steelMarkings }),
      new MeshStandardMaterial({
        color: new Color(palette.steel),
        roughness: 0.4,
        metalness: 0.55,
        side: DoubleSide,
      }),
      { name: 'steel-rails', castShadow: false, receiveShadow: true },
    )
  }
  if (steelColored.positions.length > 0) {
    addMesh(
      toColoredBufferGeometry(steelColored),
      new MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.45,
        metalness: 0.5,
        flatShading: true,
      }),
      { name: 'steel-posts', castShadow: true, receiveShadow: true },
    )
  }

  // Edificios: techos y muros comparten material con textura de estuco.
  const buildingMaterial = new MeshStandardMaterial({
    vertexColors: true,
    map: textured ? textures!.wall : null,
    roughness: 0.86,
    metalness: 0.0,
    side: DoubleSide,
  })
  const buildingTopMaterial = new MeshStandardMaterial({
    vertexColors: true,
    map: textured ? textures!.roof : null,
    roughness: 0.88,
    metalness: 0.0,
    side: DoubleSide,
  })
  if (buildingTops.positions.length > 0) {
    addMesh(toColoredBufferGeometry(buildingTops), buildingTopMaterial, {
      name: 'buildings-top',
      castShadow: true,
      receiveShadow: true,
    })
  }
  if (buildingSides.positions.length > 0) {
    addMesh(toColoredBufferGeometry(buildingSides), buildingMaterial, {
      name: 'buildings-sides',
      castShadow: true,
      receiveShadow: true,
    })
  }
  if (windows.positions.length > 0) {
    addMesh(
      toColoredBufferGeometry(windows),
      new MeshBasicMaterial({
        vertexColors: true,
        toneMapped: false,
        side: DoubleSide,
      }),
      { name: 'building-windows' },
    )
  }

  // ── Vehículos, alumbrado y mobiliario ──
  buildVehiclesAndFurniture(
    scene,
    palette,
    infos,
    isBridgeRoute
      ? {
          deckTopAt,
          liftAt: routeLiftAt,
          total: routeTotal,
          ribbon,
        }
      : null,
    { painted, windows },
  )
  if (painted.positions.length > 0) {
    addMesh(
      toColoredBufferGeometry(painted),
      new MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.52,
        metalness: 0.18,
        side: DoubleSide,
      }),
      { name: 'street-furniture', castShadow: false, receiveShadow: true },
    )
  }

  // ── Vegetación ──
  const treeDescriptors = collectTreeDescriptors(scene, palette, infos)
  const vegetation = createVegetationObjects(treeDescriptors, palette, track)
  for (const mesh of vegetation.meshes) {
    root.add(mesh)
    meshes.push(mesh)
  }

  // ── Luces ──
  const hemisphere = new HemisphereLight(
    new Color(palette.hemiSky),
    new Color(palette.hemiGround),
    palette.hemiIntensity,
  )
  const ambient = new AmbientLight(
    new Color(palette.ambient),
    palette.ambientIntensity,
  )
  const sun = new DirectionalLight(
    new Color(palette.sun),
    palette.sunIntensity,
  )
  const sunOffset = palette.daylight
    ? new Vector3(-165, 240, 190)
    : new Vector3(-150, 240, 170)
  sun.position.copy(focusWorld).add(sunOffset)
  sun.target.position.copy(focusWorld)
  sun.castShadow = true
  const shadowSize = palette.daylight ? 2048 : 1536
  sun.shadow.mapSize.set(shadowSize, shadowSize)
  const shadowSpan = Math.max(78, scene.frameHalfExtent * 2.5)
  sun.shadow.camera.left = -shadowSpan
  sun.shadow.camera.right = shadowSpan
  sun.shadow.camera.top = shadowSpan
  sun.shadow.camera.bottom = -shadowSpan
  sun.shadow.camera.near = 10
  sun.shadow.camera.far = 900
  sun.shadow.bias = -0.00045
  sun.shadow.normalBias = 0.05
  root.add(hemisphere, ambient, sun, sun.target)
  if (palette.daylight) {
    const fill = new DirectionalLight(new Color('#a8c9ea'), 0.28)
    fill.position
      .copy(focusWorld)
      .add(new Vector3(180, 120, -160))
    fill.target.position.copy(focusWorld)
    root.add(fill, fill.target)
  }

  const triangles = meshes.reduce((total, mesh) => {
    const geometry = mesh.geometry
    if (mesh instanceof InstancedMesh) {
      const index = geometry.getIndex()
      const count = index ? index.count : geometry.getAttribute('position').count
      return total + Math.floor(count / 3) * mesh.count
    }
    const index = geometry.getIndex()
    const count = index ? index.count : geometry.getAttribute('position').count
    return total + Math.floor(count / 3)
  }, 0)

  root.userData.disposables = disposables
  return {
    root,
    meshes,
    triangles,
    trees: vegetation.trees,
    camera,
    cameraMode,
    focusWorld,
    cameraDistance,
    routePath,
  }
}

function markWhite(positions: number[]): boolean {
  return positions.length >= 9
}

// ── API pública ───────────────────────────────────────────────────────────

export function renderManeuver3D(
  geometry: ManeuverSceneGeometry,
  vectors: ManeuverVectorData,
  options: RenderOptions,
  extras: { terrain?: TerrainData | null } = {},
): RenderResult {
  const width = Math.max(160, Math.round(options.width))
  const height = Math.max(160, Math.round(options.height))
  const pixelRatio =
    options.pixelRatio ??
    (typeof window !== 'undefined'
      ? Math.min(2, Math.max(1.5, window.devicePixelRatio || 1))
      : 1)
  const startedAt =
    typeof performance !== 'undefined' ? performance.now() : Date.now()
  const prepared = prepareManeuverScene(
    geometry,
    vectors,
    options,
    extras.terrain ?? null,
  )
  const palette = resolveManeuverPalette(prepared.options.theme)
  const textures = palette.textured
    ? createManeuverTextures(palette)
    : null

  const canvas = document.createElement('canvas')
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  })
  renderer.outputColorSpace = SRGBColorSpace
  if (palette.daylight) {
    renderer.toneMapping = ACESFilmicToneMapping
    renderer.toneMappingExposure = palette.exposure
  } else {
    renderer.toneMapping = NoToneMapping
  }
  renderer.setPixelRatio(pixelRatio)
  renderer.setSize(width, height, false)
  renderer.setClearColor(new Color(palette.background), 1)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap

  const aspect = width / height
  const cameraMode = resolveCameraMode(prepared, palette)
  const tiltDeg = defaultTilt(
    geometry.kind,
    cameraMode,
    options.tiltDeg,
  )
  const built = createSceneObjects(
    prepared,
    palette,
    textures,
    aspect,
    tiltDeg,
  )
  renderer.render(built.root, built.camera)
  const dataUrl = canvas.toDataURL('image/png')
  const renderMs =
    (typeof performance !== 'undefined' ? performance.now() : Date.now()) -
    startedAt

  const disposables = (built.root.userData.disposables ?? []) as Array<{
    dispose: () => void
  }>
  for (const item of disposables) {
    try {
      item.dispose()
    } catch {
      // Liberación best-effort.
    }
  }
  try {
    textures?.dispose()
  } catch {
    // Texturas ya liberadas.
  }
  try {
    renderer.dispose()
    renderer.forceContextLoss()
  } catch {
    // En algunos navegadores el contexto ya no existe.
  }

  return {
    dataUrl,
    width,
    height,
    routePath: built.routePath,
    stats: {
      ...prepared.stats,
      trees: built.trees,
      triangles: built.triangles,
      renderMs,
    },
  }
}
