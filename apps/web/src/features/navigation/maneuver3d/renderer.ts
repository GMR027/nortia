import {
  AmbientLight,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  NoToneMapping,
  OrthographicCamera,
  PCFShadowMap,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three'
import type { ManeuverSceneGeometry } from '../maneuverMap'
import {
  buildExtrudedPolygonMeshData,
  buildFlatPolygonMeshData,
  buildRibbonMeshData,
  dashedPolylineQuads,
  mergeMeshData,
  pointDistance,
  type MeshData,
} from './geometry'
import { MANEUVER_3D_PALETTE } from './palette'
import {
  prepareManeuverScene,
  ROAD_MARKING_Y,
  ROAD_THICKNESS,
  ROAD_TOP_Y,
  ROUTE_THICKNESS,
  ROUTE_TOP_Y,
  type PreparedManeuverScene,
  type PreparedRoad,
} from './scene'
import type {
  LocalPoint,
  ManeuverVectorData,
  RenderOptions,
  RenderResult,
} from './types'

const BRIDGE_LIFT = 12.0
const BRIDGE_DECK_THICKNESS = 1.2
const BRIDGE_DECK_HALF_WIDTH = 4.8

type ColoredPositions = {
  positions: number[]
  colors: number[]
}

function appendColored(
  target: ColoredPositions,
  mesh: MeshData,
  color: Color,
): void {
  for (let index = 0; index < mesh.positions.length; index += 3) {
    target.positions.push(
      mesh.positions[index],
      mesh.positions[index + 1],
      mesh.positions[index + 2],
    )
    target.colors.push(color.r, color.g, color.b)
  }
}

function toBufferGeometry(
  mesh: MeshData,
  colors?: number[],
): BufferGeometry {
  const geometry = new BufferGeometry()
  geometry.setAttribute(
    'position',
    new BufferAttribute(new Float32Array(mesh.positions), 3),
  )
  if (colors) {
    geometry.setAttribute(
      'color',
      new BufferAttribute(new Float32Array(colors), 3),
    )
  }
  geometry.computeVertexNormals()
  return geometry
}

function toColoredBufferGeometry(data: ColoredPositions): BufferGeometry {
  const geometry = new BufferGeometry()
  geometry.setAttribute(
    'position',
    new BufferAttribute(new Float32Array(data.positions), 3),
  )
  geometry.setAttribute(
    'color',
    new BufferAttribute(new Float32Array(data.colors), 3),
  )
  geometry.computeVertexNormals()
  return geometry
}

function shade(base: Color, variation: number, seed: number): Color {
  const factor = 1 + (seed - 0.5) * 2 * variation
  return new Color(base.r * factor, base.g * factor, base.b * factor)
}

function samplePolyline(
  points: LocalPoint[],
  spacing: number,
  skipStart: number,
  skipEnd: number,
): Array<{ point: LocalPoint; tangent: LocalPoint }> {
  const cumulative: number[] = [0]
  for (let index = 0; index < points.length - 1; index += 1) {
    cumulative.push(
      cumulative[index] + pointDistance(points[index], points[index + 1]),
    )
  }
  const total = cumulative[cumulative.length - 1] ?? 0
  if (total <= spacing) return []
  const samples: Array<{ point: LocalPoint; tangent: LocalPoint }> = []
  for (
    let distance = skipStart;
    distance <= total - skipEnd;
    distance += spacing
  ) {
    let index = 0
    while (index < points.length - 2 && cumulative[index + 1] < distance) {
      index += 1
    }
    const a = points[index]
    const b = points[index + 1] ?? a
    const span = (cumulative[index + 1] ?? 0) - cumulative[index]
    const fraction = span > 0 ? (distance - cumulative[index]) / span : 0
    const point = {
      x: a.x + (b.x - a.x) * fraction,
      y: a.y + (b.y - a.y) * fraction,
    }
    const dx = b.x - a.x
    const dy = b.y - a.y
    const length = Math.hypot(dx, dy) || 1
    samples.push({ point, tangent: { x: dx / length, y: dy / length } })
  }
  return samples
}

function roadDashOffsets(road: PreparedRoad): number[] {
  if (road.roadClass === 'service') return []
  if (road.closed) {
    return [-road.halfWidth * 0.62, road.halfWidth * 0.62]
  }
  if (
    road.roadClass === 'motorway' ||
    road.roadClass === 'trunk' ||
    road.roadClass === 'primary' ||
    road.roadClass === 'secondary'
  ) {
    return [-road.halfWidth * 0.52, road.halfWidth * 0.52]
  }
  return [0]
}

function buildBridgePillars(scene: PreparedManeuverScene): ColoredPositions {
  const pillars: ColoredPositions = { positions: [], colors: [] }
  const deckBottom = ROAD_TOP_Y + BRIDGE_LIFT - BRIDGE_DECK_THICKNESS
  const samples = samplePolyline(scene.route.core, 25, 22, 16)
  const pillarColor = new Color(MANEUVER_3D_PALETTE.bridgePillar)
  samples.forEach(({ point, tangent }, index) => {
    const normal = { x: -tangent.y, y: tangent.x }
    const along = 1.45
    const across = 2.7
    const ring: LocalPoint[] = [
      {
        x: point.x + normal.x * across + tangent.x * along,
        y: point.y + normal.y * across + tangent.y * along,
      },
      {
        x: point.x + normal.x * across - tangent.x * along,
        y: point.y + normal.y * across - tangent.y * along,
      },
      {
        x: point.x - normal.x * across - tangent.x * along,
        y: point.y - normal.y * across - tangent.y * along,
      },
      {
        x: point.x - normal.x * across + tangent.x * along,
        y: point.y - normal.y * across + tangent.y * along,
      },
    ]
    const extruded = buildExtrudedPolygonMeshData([ring], 0, deckBottom)
    const color = shade(pillarColor, 0.08, index % 3 === 0 ? 0.35 : 0.55)
    appendColored(pillars, extruded.top, color)
    appendColored(pillars, extruded.sides, shade(color, 0.25, 0.2))
  })
  return pillars
}

function createSceneObjects(scene: PreparedManeuverScene) {
  const disposables: Array<{ dispose: () => void }> = []
  const root = new Scene()
  const meshes: Mesh[] = []
  const palette = MANEUVER_3D_PALETTE
  const isBridge = scene.kind === 'bridge'
  const routeLift = isBridge ? BRIDGE_LIFT : 0

  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item)
    return item
  }

  const addMesh = (
    geometry: BufferGeometry,
    material: MeshLambertMaterial | MeshBasicMaterial | ShadowMaterial,
    options: {
      name: string
      castShadow?: boolean
      receiveShadow?: boolean
      renderOrder?: number
    },
  ) => {
    track(geometry)
    track(material)
    const mesh = new Mesh(geometry, material)
    mesh.name = options.name
    mesh.castShadow = options.castShadow ?? false
    mesh.receiveShadow = options.receiveShadow ?? false
    if (options.renderOrder !== undefined) {
      mesh.renderOrder = options.renderOrder
    }
    root.add(mesh)
    meshes.push(mesh)
    return mesh
  }

  // Fondo y plano que solo recibe sombras.
  const background = new Color(palette.background)
  const groundGeometry = new PlaneGeometry(2200, 2200)
  groundGeometry.rotateX(-Math.PI / 2)
  const groundMaterial = new MeshBasicMaterial({ color: background })
  addMesh(groundGeometry, groundMaterial, { name: 'ground' })

  // Áreas de suelo (parques, agua, usos de suelo).
  const areaPositions: ColoredPositions = { positions: [], colors: [] }
  const areaColors: Record<string, Color> = {
    landuse: new Color(palette.areaLanduse),
    park: new Color(palette.areaPark),
    water: new Color(palette.areaWater),
  }
  scene.areas.forEach((area, index) => {
    const mesh = buildFlatPolygonMeshData(area.rings, 0.02)
    const base = areaColors[area.kind] ?? areaColors.landuse
    appendColored(areaPositions, mesh, shade(base, 0.05, (index * 0.37) % 1))
  })
  if (areaPositions.positions.length > 0) {
    addMesh(
      toColoredBufferGeometry(areaPositions),
      new MeshBasicMaterial({ vertexColors: true }),
      { name: 'areas' },
    )
  }

  // Plano receptor de sombras por encima del suelo y debajo de vialidades.
  const shadowGeometry = new PlaneGeometry(2000, 2000)
  shadowGeometry.rotateX(-Math.PI / 2)
  shadowGeometry.translate(0, 0.05, 0)
  addMesh(
    shadowGeometry,
    new ShadowMaterial({
      color: new Color(palette.groundShadow),
      opacity: 0.48,
      transparent: true,
    }),
    { name: 'shadow-receiver', receiveShadow: true },
  )

  // Vialidades de contexto.
  const roadTops: ColoredPositions = { positions: [], colors: [] }
  const roadSides: ColoredPositions = { positions: [], colors: [] }
  const markingPositions: number[] = []
  const topColor = new Color(palette.roadTop)
  const sideColor = new Color(palette.roadSide)

  scene.roads.forEach((road) => {
    const ribbon = buildRibbonMeshData(
      road.points,
      road.halfWidth,
      ROAD_TOP_Y,
      ROAD_THICKNESS,
    )
    const roadTopTone = shade(topColor, 0.04, (road.seed * 0.173) % 1)
    appendColored(roadTops, ribbon.top, roadTopTone)
    appendColored(roadSides, ribbon.sides, shade(sideColor, 0.03, 0.5))

    for (const offset of roadDashOffsets(road)) {
      const dashes = dashedPolylineQuads(road.points, {
        offset,
        dashLength: road.roadClass === 'minor' ? 2.4 : 3.1,
        gapLength: road.roadClass === 'minor' ? 3.4 : 3.8,
        halfWidth: 0.16,
        height: ROAD_MARKING_Y,
      })
      markingPositions.push(...dashes.positions)
    }
  })

  // Puente: tablero elevado y pilas.
  if (isBridge) {
    const deck = buildRibbonMeshData(
      scene.route.ribbon,
      BRIDGE_DECK_HALF_WIDTH,
      ROAD_TOP_Y + BRIDGE_LIFT,
      BRIDGE_DECK_THICKNESS,
    )
    appendColored(roadTops, deck.top, new Color(palette.bridgeDeckTop))
    appendColored(roadSides, deck.sides, new Color(palette.bridgeDeckSide))
  }

  if (roadTops.positions.length > 0) {
    addMesh(
      toColoredBufferGeometry(roadTops),
      new MeshLambertMaterial({
        vertexColors: true,
        flatShading: true,
        side: DoubleSide,
      }),
      { name: 'roads-top', castShadow: true, receiveShadow: true },
    )
  }
  if (roadSides.positions.length > 0) {
    addMesh(
      toColoredBufferGeometry(roadSides),
      new MeshLambertMaterial({
        vertexColors: true,
        flatShading: true,
        side: DoubleSide,
      }),
      { name: 'roads-sides', castShadow: true, receiveShadow: true },
    )
  }
  if (markingPositions.length > 0) {
    addMesh(
      toBufferGeometry({ positions: markingPositions }),
      new MeshBasicMaterial({
        color: new Color(palette.laneMarking),
        transparent: true,
        opacity: 0.88,
      }),
      { name: 'lane-markings' },
    )
  }

  // Edificios reales extruidos.
  const buildingTops: ColoredPositions = { positions: [], colors: [] }
  const buildingSides: ColoredPositions = { positions: [], colors: [] }
  const buildingTopBase = new Color(palette.buildingTop)
  const buildingSideBase = new Color(palette.buildingSide)
  scene.buildings.forEach((building) => {
    const mesh = buildExtrudedPolygonMeshData(
      building.rings,
      building.minHeight,
      building.height,
    )
    const seed = (building.seed * 0.618) % 1
    appendColored(
      buildingTops,
      mesh.top,
      shade(buildingTopBase, 0.14, seed),
    )
    appendColored(
      buildingSides,
      mesh.sides,
      shade(buildingSideBase, 0.18, (seed + 0.33) % 1),
    )
  })
  if (buildingTops.positions.length > 0) {
    addMesh(
      toColoredBufferGeometry(buildingTops),
      new MeshLambertMaterial({
        vertexColors: true,
        flatShading: true,
        side: DoubleSide,
      }),
      { name: 'buildings-top', castShadow: true, receiveShadow: true },
    )
  }
  if (buildingSides.positions.length > 0) {
    addMesh(
      toColoredBufferGeometry(buildingSides),
      new MeshLambertMaterial({
        vertexColors: true,
        flatShading: true,
        side: DoubleSide,
      }),
      { name: 'buildings-sides', castShadow: true, receiveShadow: true },
    )
  }
  if (isBridge) {
    const pillars = buildBridgePillars(scene)
    if (pillars.positions.length > 0) {
      addMesh(
        toColoredBufferGeometry(pillars),
        new MeshLambertMaterial({
          vertexColors: true,
          flatShading: true,
          side: DoubleSide,
        }),
        // Las pilas no reciben la sombra del tablero para que se lean.
        { name: 'bridge-pillars', castShadow: true, receiveShadow: false },
      )
    }
  }

  // Ruta ámbar elevada con flecha y resplandor.
  const routeTopY = ROUTE_TOP_Y + routeLift
  const routeBottomY = routeTopY - ROUTE_THICKNESS
  const routeRibbon = buildRibbonMeshData(
    scene.route.ribbon,
    scene.options.routeHalfWidthM,
    routeTopY,
    ROUTE_THICKNESS,
  )
  const arrowExtruded = buildExtrudedPolygonMeshData(
    [scene.route.arrow],
    routeBottomY,
    ROUTE_THICKNESS + 0.02,
  )
  const routeTopMesh = mergeMeshData(routeRibbon.top, arrowExtruded.top)
  const routeSideMesh = mergeMeshData(routeRibbon.sides, arrowExtruded.sides)

  const glowRibbon = buildRibbonMeshData(
    scene.route.ribbon,
    scene.options.routeHalfWidthM + 1.7,
    routeTopY - 0.05,
    0.01,
  )
  addMesh(
    toBufferGeometry(glowRibbon.top),
    new MeshBasicMaterial({
      color: new Color(palette.routeGlow),
      transparent: true,
      opacity: 0.13,
      depthWrite: false,
      side: DoubleSide,
    }),
    { name: 'route-glow', renderOrder: 1 },
  )
  addMesh(
    toBufferGeometry(routeSideMesh),
    new MeshLambertMaterial({
      color: new Color(palette.routeSide),
      flatShading: true,
      side: DoubleSide,
    }),
    { name: 'route-sides', castShadow: true, receiveShadow: true },
  )
  addMesh(
    toBufferGeometry(routeTopMesh),
    new MeshBasicMaterial({
      color: new Color(palette.routeTop),
    }),
    { name: 'route-top' },
  )

  const triangles =
    [...meshes].reduce((total, mesh) => {
      const position = mesh.geometry.getAttribute('position')
      return total + Math.floor(position.count / 3)
    }, 0)

  return { root, meshes, disposables, triangles }
}

function defaultTilt(kind: ManeuverSceneGeometry['kind'], override?: number) {
  if (override !== undefined) return override
  if (kind === 'bridge' || kind === 'tunnel') return 56
  if (kind === 'roundabout') return 17
  return 26
}

function fitCamera(
  camera: OrthographicCamera,
  scene: PreparedManeuverScene,
  tiltDeg: number,
  focusWorld: Vector3,
) {
  const tilt = (tiltDeg * Math.PI) / 180
  const distance = 900
  camera.position.set(
    focusWorld.x,
    Math.cos(tilt) * distance,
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
    point.set(framePoint.x, 0.5, -framePoint.y)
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
  const padX = 0.09
  const padY = 0.09
  const aspect =
    (camera.right - camera.left) / (camera.top - camera.bottom) || 1
  const neededWidth = spanX / (1 - padX * 2)
  const neededHeight = spanY / (1 - padY * 2)
  const viewHeight = Math.max(neededHeight, neededWidth / aspect)
  const viewWidth = viewHeight * aspect
  camera.left = centerX - viewWidth / 2
  camera.right = centerX + viewWidth / 2
  camera.top = centerY + viewHeight / 2
  camera.bottom = centerY - viewHeight / 2
  camera.near = 1
  camera.far = 3000
  camera.updateProjectionMatrix()
}

export function renderManeuver3D(
  geometry: ManeuverSceneGeometry,
  vectors: ManeuverVectorData,
  options: RenderOptions,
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
  const prepared = prepareManeuverScene(geometry, vectors, options)

  const canvas = document.createElement('canvas')
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  })
  renderer.outputColorSpace = SRGBColorSpace
  renderer.toneMapping = NoToneMapping
  renderer.setPixelRatio(pixelRatio)
  renderer.setSize(width, height, false)
  renderer.setClearColor(new Color(MANEUVER_3D_PALETTE.background), 1)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap

  const tiltDeg = defaultTilt(geometry.kind, options.tiltDeg)
  const focusWorld = new Vector3(
    prepared.focus.x,
    0.5,
    -prepared.focus.y,
  )
  const aspect = width / height
  const camera = new OrthographicCamera(-aspect, aspect, 1, -1, 1, 3000)
  fitCamera(camera, prepared, tiltDeg, focusWorld)

  const { root, disposables, triangles } = createSceneObjects(prepared)

  const hemisphere = new HemisphereLight(0xbcd4f0, 0x07111c, 1.25)
  const ambient = new AmbientLight(0x8fa8c4, 0.55)
  const sun = new DirectionalLight(0xfff4dd, 2.15)
  sun.position.set(
    focusWorld.x - 150,
    240,
    focusWorld.z + 170,
  )
  sun.target.position.set(focusWorld.x, 0, focusWorld.z)
  sun.castShadow = true
  sun.shadow.mapSize.set(1536, 1536)
  const shadowSpan = Math.max(70, prepared.frameHalfExtent * 2.3)
  sun.shadow.camera.left = -shadowSpan
  sun.shadow.camera.right = shadowSpan
  sun.shadow.camera.top = shadowSpan
  sun.shadow.camera.bottom = -shadowSpan
  sun.shadow.camera.near = 20
  sun.shadow.camera.far = 720
  sun.shadow.bias = -0.0006
  sun.shadow.normalBias = 0.03
  root.add(hemisphere, ambient, sun, sun.target)

  renderer.render(root, camera)
  const dataUrl = canvas.toDataURL('image/png')
  const renderMs =
    (typeof performance !== 'undefined' ? performance.now() : Date.now()) -
    startedAt

  for (const item of disposables) {
    try {
      item.dispose()
    } catch {
      // Liberación best-effort.
    }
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
    stats: {
      ...prepared.stats,
      triangles,
      renderMs,
    },
  }
}
