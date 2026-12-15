import { distanceMeters, bearingDegrees } from '../geo'
import type {
  ManeuverRoutePoint,
  ManeuverSceneGeometry,
} from '../maneuverMap'
import { createRouteUpProjection } from './projection'
import type {
  LngLatTuple,
  LocalPoint,
  ManeuverVectorData,
  Scenario,
  TerrainData,
  VectorArea,
  VectorBuilding,
  VectorRoad,
  RoadClass,
} from './types'

function cumulativeDistances(points: LngLatTuple[]): number[] {
  const cumulative = [0]
  for (let index = 1; index < points.length; index += 1) {
    const a = { lng: points[index - 1][0], lat: points[index - 1][1] }
    const b = { lng: points[index][0], lat: points[index][1] }
    cumulative.push(cumulative[index - 1] + distanceMeters(a, b))
  }
  return cumulative
}

function geometryFromPoints(options: {
  id: string
  kind: ManeuverSceneGeometry['kind']
  points: LngLatTuple[]
  actionIndex: number
  endIndex?: number
  approachBearing?: number
  roundaboutExit?: number
}): ManeuverSceneGeometry {
  const cumulative = cumulativeDistances(options.points)
  const route: ManeuverRoutePoint[] = options.points.map(
    ([lng, lat], index) => ({
      lng,
      lat,
      distance: cumulative[index],
    }),
  )
  const start = options.points[0]
  const next = options.points[1] ?? start
  const bearing =
    options.approachBearing ??
    bearingDegrees(
      { lng: start[0], lat: start[1] },
      { lng: next[0], lat: next[1] },
    )
  return {
    id: options.id,
    kind: options.kind,
    route,
    actionDistance: cumulative[options.actionIndex],
    endDistance: cumulative[options.endIndex ?? options.actionIndex],
    approachBearing: bearing,
    ...(options.roundaboutExit !== undefined
      ? { roundaboutExit: options.roundaboutExit }
      : {}),
  }
}

function interpolateTuple(
  a: LngLatTuple,
  b: LngLatTuple,
  fraction: number,
): LngLatTuple {
  return [a[0] + (b[0] - a[0]) * fraction, a[1] + (b[1] - a[1]) * fraction]
}

// ── Muestra real: giro a la derecha en Calle Antonio Navarro × Félix Ortega ──
const REAL_TURN_ID = 'real-turn-la-paz'
const TURN_INTERSECTION: LngLatTuple = [-110.31328, 24.14374]
const TURN_APPROACH_END: LngLatTuple = [-110.31809, 24.14707]
const TURN_APPROACH_PREVIOUS: LngLatTuple = [-110.31234, 24.14309]

function buildRealRightTurn(): ManeuverSceneGeometry {
  const approachStart = interpolateTuple(
    TURN_INTERSECTION,
    TURN_APPROACH_END,
    0.085,
  )
  const approachMiddle = interpolateTuple(
    TURN_INTERSECTION,
    TURN_APPROACH_END,
    0.04,
  )
  const afterIntersection = interpolateTuple(
    TURN_INTERSECTION,
    TURN_APPROACH_PREVIOUS,
    0.02,
  )
  const exit1: LngLatTuple = [-110.3135, 24.14347]
  const exit2: LngLatTuple = [-110.31373, 24.14318]
  const exit3: LngLatTuple = [-110.31398, 24.1429]
  const exit4: LngLatTuple = [-110.31435, 24.14248]
  const points: LngLatTuple[] = [
    approachStart,
    approachMiddle,
    TURN_INTERSECTION,
    afterIntersection,
    exit1,
    exit2,
    exit3,
    exit4,
  ]
  // Evita duplicados si la interpolación coincide con la intersección.
  const cleaned = points.filter(
    (point, index, list) =>
      index === 0 ||
      Math.abs(point[0] - list[index - 1][0]) > 1e-7 ||
      Math.abs(point[1] - list[index - 1][1]) > 1e-7,
  )
  const actionIndex = cleaned.findIndex(
    (point) =>
      Math.abs(point[0] - TURN_INTERSECTION[0]) < 1e-7 &&
      Math.abs(point[1] - TURN_INTERSECTION[1]) < 1e-7,
  )
  return geometryFromPoints({
    id: REAL_TURN_ID,
    kind: 'turn',
    points: cleaned,
    actionIndex,
    endIndex: actionIndex,
  })
}

const realRightTurn = buildRealRightTurn()

// ── Fixtures sintéticas para glorieta e intercambio ──
const FIXTURE_ORIGIN = { lng: -110.3045, lat: 24.1435 }

type FixtureProjection = ReturnType<typeof createRouteUpProjection>

function fixtureToLngLat(
  projection: FixtureProjection,
  points: LocalPoint[],
): LngLatTuple[] {
  return points.map((point) => projection.unproject(point))
}

function circleLocal(
  center: LocalPoint,
  radius: number,
  segments: number,
): LocalPoint[] {
  const points: LocalPoint[] = []
  for (let index = 0; index <= segments; index += 1) {
    const angle = (index / segments) * Math.PI * 2
    points.push({
      x: center.x + Math.cos(angle) * radius,
      y: center.y + Math.sin(angle) * radius,
    })
  }
  return points
}

function ellipseLocal(
  center: LocalPoint,
  radiusX: number,
  radiusY: number,
  segments: number,
): LocalPoint[] {
  const points: LocalPoint[] = []
  for (let index = 0; index <= segments; index += 1) {
    const angle = (index / segments) * Math.PI * 2
    points.push({
      x: center.x + Math.cos(angle) * radiusX,
      y: center.y + Math.sin(angle) * radiusY,
    })
  }
  return points
}

function rectLocal(
  center: LocalPoint,
  width: number,
  depth: number,
): LocalPoint[] {
  const halfW = width / 2
  const halfD = depth / 2
  return [
    { x: center.x - halfW, y: center.y - halfD },
    { x: center.x + halfW, y: center.y - halfD },
    { x: center.x + halfW, y: center.y + halfD },
    { x: center.x - halfW, y: center.y + halfD },
  ]
}

function smoothstep(value: number): number {
  const t = Math.max(0, Math.min(1, value))
  return t * t * (3 - 2 * t)
}

/**
 * Construye un DEM sintético en coordenadas locales para las muestras.
 * La proyección de las fixtures es norte-arriba, así que la malla coincide
 * con la rejilla geográfica que usan las teselas reales.
 */
function buildFixtureTerrain(
  projection: FixtureProjection,
  halfSize: number,
  step: number,
  heightAt: (point: LocalPoint) => number,
): TerrainData {
  const cols = Math.round((halfSize * 2) / step) + 1
  const rows = cols
  const southWest = projection.unproject({ x: -halfSize, y: -halfSize })
  const northEast = projection.unproject({ x: halfSize, y: halfSize })
  const elevations = new Float32Array(cols * rows)
  for (let row = 0; row < rows; row += 1) {
    const y = halfSize - row * step
    for (let col = 0; col < cols; col += 1) {
      const x = -halfSize + col * step
      elevations[row * cols + col] = heightAt({ x, y })
    }
  }
  return {
    bounds: {
      minLng: southWest[0],
      maxLng: northEast[0],
      minLat: southWest[1],
      maxLat: northEast[1],
    },
    width: cols,
    height: rows,
    elevations,
    zoom: 0,
    source: 'synthetic',
    tilesLoaded: 0,
  }
}

function fixtureRoad(
  projection: FixtureProjection,
  points: LocalPoint[],
  options: {
    roadClass: RoadClass
    brunnel?: string | null
    layer?: number
    ramp?: boolean
    oneway?: number
    surface?: string | null
    subclass?: string | null
  },
): VectorRoad {
  return {
    roadClass: options.roadClass,
    points: fixtureToLngLat(projection, points),
    brunnel: options.brunnel ?? null,
    layer: options.layer ?? 0,
    ramp: options.ramp ?? false,
    oneway: options.oneway ?? 0,
    surface: options.surface ?? 'paved',
    subclass: options.subclass ?? null,
  }
}

function fixtureBuilding(
  projection: FixtureProjection,
  center: LocalPoint,
  width: number,
  depth: number,
  height: number,
  colour?: string,
): VectorBuilding {
  return {
    rings: [
      fixtureToLngLat(projection, rectLocal(center, width, depth)),
    ],
    height,
    minHeight: 0,
    colour: colour ?? null,
  }
}

function fixtureArea(
  projection: FixtureProjection,
  kind: VectorArea['kind'],
  points: LocalPoint[] | LngLatTuple[],
  detail?: string,
  subclass?: string,
): VectorArea {
  const first = points[0]
  const alreadyLngLat =
    first !== undefined &&
    Array.isArray(first) &&
    Math.abs(first[0] - FIXTURE_ORIGIN.lng) < 0.5 &&
    Math.abs(first[1] - FIXTURE_ORIGIN.lat) < 0.5
  return {
    kind,
    rings: [
      alreadyLngLat
        ? (points as LngLatTuple[])
        : fixtureToLngLat(projection, points as LocalPoint[]),
    ],
    detail: detail ?? null,
    subclass: subclass ?? null,
  }
}

function buildRoundaboutFixture(): {
  geometry: ManeuverSceneGeometry
  vectors: ManeuverVectorData
  terrain: TerrainData
} {
  const projection = createRouteUpProjection(FIXTURE_ORIGIN, 0)
  const ringCenter: LocalPoint = { x: 0, y: 22 }
  const ringRadius = 22
  const routeLocal: LocalPoint[] = [
    { x: 0, y: -55 },
    { x: 0, y: -28 },
    { x: 0, y: 0 },
  ]
  const arcSteps = 12
  for (let step = 1; step <= arcSteps; step += 1) {
    const angle = -Math.PI / 2 + (step / arcSteps) * (Math.PI / 2)
    routeLocal.push({
      x: ringCenter.x + Math.cos(angle) * ringRadius,
      y: ringCenter.y + Math.sin(angle) * ringRadius,
    })
  }
  const eastPoint = {
    x: ringCenter.x + ringRadius,
    y: ringCenter.y,
  }
  for (const x of [eastPoint.x + 12, eastPoint.x + 26, eastPoint.x + 40, eastPoint.x + 58, eastPoint.x + 78]) {
    routeLocal.push({ x, y: eastPoint.y })
  }
  const routePoints = fixtureToLngLat(projection, routeLocal)
  const actionIndex = 2
  const eastIndex = 3 + arcSteps
  const geometry = geometryFromPoints({
    id: 'fixture-roundabout',
    kind: 'roundabout',
    points: routePoints,
    actionIndex,
    endIndex: eastIndex,
    approachBearing: 0,
    roundaboutExit: 2,
  })

  const armsLocal: LocalPoint[][] = [
    [
      { x: 0, y: -170 },
      { x: 0, y: 0 },
    ],
    [
      { x: 0, y: 44 },
      { x: 0, y: 170 },
    ],
    [
      { x: 22, y: 22 },
      { x: 170, y: 22 },
    ],
    [
      { x: -170, y: 22 },
      { x: -22, y: 22 },
    ],
  ]
  const roads: VectorRoad[] = [
    fixtureRoad(projection, circleLocal(ringCenter, ringRadius, 64), {
      roadClass: 'secondary',
    }),
    ...armsLocal.map((arm) =>
      fixtureRoad(projection, arm, { roadClass: 'secondary' }),
    ),
  ]
  const buildings: VectorBuilding[] = [
    fixtureBuilding(projection, { x: -62, y: 58 }, 27, 19, 16, '#e3d7c3'),
    fixtureBuilding(projection, { x: -64, y: 88 }, 24, 17, 11, '#d6c1aa'),
    fixtureBuilding(projection, { x: -98, y: 68 }, 22, 22, 21, '#dcd5c8'),
    fixtureBuilding(projection, { x: 58, y: 60 }, 28, 19, 13, '#d8ccb8'),
    fixtureBuilding(projection, { x: 62, y: 92 }, 24, 20, 18, '#e1d4bc'),
    fixtureBuilding(projection, { x: 94, y: 68 }, 22, 21, 24, '#cfc6b6'),
    fixtureBuilding(projection, { x: -56, y: -8 }, 26, 19, 15, '#e0d2bb'),
    fixtureBuilding(projection, { x: -94, y: -14 }, 23, 19, 12, '#d4c8b4'),
    fixtureBuilding(projection, { x: 56, y: -8 }, 27, 20, 12, '#d9cec0'),
    fixtureBuilding(projection, { x: 93, y: -15 }, 22, 20, 22, '#d2c1a9'),
  ]

  const areas: VectorArea[] = [
    // Isla central.
    fixtureArea(
      projection,
      'park',
      fixtureToLngLat(
        projection,
        circleLocal(ringCenter, ringRadius - 6.2, 48),
      ),
      'park',
      'park',
    ),
    // Parques y arbolados en las cuatro esquinas.
    fixtureArea(
      projection,
      'park',
      fixtureToLngLat(projection, rectLocal({ x: -112, y: 52 }, 150, 66)),
      'park',
      'park',
    ),
    fixtureArea(
      projection,
      'park',
      fixtureToLngLat(projection, rectLocal({ x: 112, y: 52 }, 150, 66)),
      'park',
      'park',
    ),
    fixtureArea(
      projection,
      'park',
      fixtureToLngLat(projection, rectLocal({ x: -112, y: -54 }, 150, 78)),
      'park',
      'park',
    ),
    fixtureArea(
      projection,
      'park',
      fixtureToLngLat(projection, rectLocal({ x: 112, y: -54 }, 150, 78)),
      'park',
      'park',
    ),
    fixtureArea(
      projection,
      'landcover',
      fixtureToLngLat(projection, rectLocal({ x: -112, y: 74 }, 44, 30)),
      'wood',
      'forest',
    ),
    fixtureArea(
      projection,
      'landcover',
      fixtureToLngLat(projection, rectLocal({ x: 108, y: -66 }, 42, 28)),
      'wood',
      'forest',
    ),
    // Estanque en el parque suroeste.
    fixtureArea(
      projection,
      'water',
      fixtureToLngLat(
        projection,
        ellipseLocal({ x: -78, y: -36 }, 14, 9, 32),
      ),
      'pond',
      'pond',
    ),
  ]

  const terrain = buildFixtureTerrain(projection, 360, 8, ({ x, y }) => {
    return (
      1.7 * Math.sin(x / 55) +
      1.3 * Math.cos(y / 48) +
      0.6 * Math.sin((x - y) / 31) +
      0.5 * Math.cos((x + y) / 23)
    )
  })

  return {
    geometry,
    terrain,
    vectors: {
      roads,
      buildings,
      areas,
      waterways: [],
      source: 'fixture',
      tilesLoaded: 0,
    },
  }
}

/** Curva del río del intercambio (coordenadas locales). */
function bridgeRiverY(x: number): number {
  return -6 + 9 * Math.sin(x / 52) - 0.035 * x
}

function bridgeRiverHalfWidth(x: number): number {
  return 7.5 + 2.2 * Math.sin(x / 60 + 1.1)
}

function buildBridgeFixture(): {
  geometry: ManeuverSceneGeometry
  vectors: ManeuverVectorData
  terrain: TerrainData
} {
  const projection = createRouteUpProjection(FIXTURE_ORIGIN, 0)
  const routeLocal: LocalPoint[] = [
    { x: -57, y: -55 },
    { x: -50, y: -35 },
    { x: -40, y: -17 },
    { x: -21, y: 0 },
    { x: 2, y: 16 },
    { x: 24, y: 36 },
    { x: 44, y: 60 },
    { x: 58, y: 84 },
  ]
  const routePoints = fixtureToLngLat(projection, routeLocal)
  const geometry = geometryFromPoints({
    id: 'fixture-bridge',
    kind: 'bridge',
    points: routePoints,
    actionIndex: routeLocal.length - 1,
    endIndex: routeLocal.length - 1,
    approachBearing: 0,
  })

  // Vialidades superficiales.
  const boulevard: LocalPoint[] = [
    { x: -220, y: 31 },
    { x: -165, y: 25 },
    { x: -112, y: 23 },
    { x: -60, y: 25 },
    { x: -15, y: 20 },
    { x: 35, y: 18 },
    { x: 85, y: 22 },
    { x: 135, y: 18 },
    { x: 190, y: 11 },
    { x: 228, y: 4 },
  ]
  const eastAvenue: LocalPoint[] = [
    { x: 123, y: -220 },
    { x: 115, y: -155 },
    { x: 107, y: -95 },
    { x: 102, y: -35 },
    { x: 100, y: 30 },
    { x: 103, y: 92 },
    { x: 113, y: 155 },
    { x: 128, y: 220 },
  ]
  const northConnector: LocalPoint[] = [
    { x: -205, y: 128 },
    { x: -155, y: 100 },
    { x: -100, y: 74 },
    { x: -52, y: 58 },
    { x: -8, y: 44 },
    { x: 40, y: 35 },
    { x: 92, y: 34 },
  ]
  const southStreet: LocalPoint[] = [
    { x: -215, y: -46 },
    { x: -155, y: -40 },
    { x: -95, y: -36 },
    { x: -35, y: -40 },
    { x: 25, y: -44 },
    { x: 88, y: -50 },
    { x: 150, y: -54 },
    { x: 218, y: -58 },
  ]

  // Ramales elevados (viaductos) con brunnel=bridge y layer.
  const expressRamp: LocalPoint[] = [
    { x: -228, y: 86 },
    { x: -170, y: 80 },
    { x: -122, y: 69 },
    { x: -78, y: 51 },
    { x: -38, y: 35 },
    { x: 2, y: 27 },
    { x: 47, y: 29 },
    { x: 94, y: 41 },
    { x: 142, y: 59 },
    { x: 190, y: 79 },
    { x: 230, y: 98 },
  ]
  const northSouthRamp: LocalPoint[] = [
    { x: 62, y: 228 },
    { x: 56, y: 172 },
    { x: 48, y: 122 },
    { x: 38, y: 79 },
    { x: 31, y: 45 },
    { x: 36, y: 15 },
    { x: 51, y: -15 },
    { x: 74, y: -46 },
    { x: 101, y: -82 },
    { x: 136, y: -124 },
    { x: 176, y: -172 },
  ]
  const westFlyover: LocalPoint[] = [
    { x: -225, y: -126 },
    { x: -184, y: -99 },
    { x: -144, y: -73 },
    { x: -108, y: -45 },
    { x: -78, y: -14 },
    { x: -57, y: 20 },
    { x: -46, y: 56 },
    { x: -43, y: 96 },
    { x: -51, y: 142 },
    { x: -66, y: 196 },
  ]
  const railLine: LocalPoint[] = [
    { x: -228, y: -128 },
    { x: -170, y: -118 },
    { x: -108, y: -108 },
    { x: -45, y: -100 },
    { x: 18, y: -104 },
    { x: 84, y: -116 },
    { x: 150, y: -132 },
    { x: 220, y: -146 },
  ]

  const roads: VectorRoad[] = [
    fixtureRoad(projection, boulevard, {
      roadClass: 'primary',
      oneway: 0,
    }),
    fixtureRoad(projection, eastAvenue, {
      roadClass: 'secondary',
      oneway: 0,
    }),
    fixtureRoad(projection, northConnector, {
      roadClass: 'tertiary',
      oneway: 0,
    }),
    fixtureRoad(projection, southStreet, {
      roadClass: 'tertiary',
      oneway: 0,
    }),
    fixtureRoad(projection, expressRamp, {
      roadClass: 'trunk',
      brunnel: 'bridge',
      layer: 1,
      ramp: true,
      oneway: 1,
    }),
    fixtureRoad(projection, northSouthRamp, {
      roadClass: 'primary',
      brunnel: 'bridge',
      layer: 1,
      ramp: true,
      oneway: 1,
    }),
    fixtureRoad(projection, westFlyover, {
      roadClass: 'secondary',
      brunnel: 'bridge',
      layer: 2,
      ramp: true,
      oneway: 1,
    }),
    fixtureRoad(projection, railLine, {
      roadClass: 'rail',
      subclass: 'rail',
      surface: null,
    }),
  ]

  const buildings: VectorBuilding[] = [
    // Noroeste.
    fixtureBuilding(projection, { x: -168, y: 132 }, 28, 22, 15, '#ddd2c0'),
    fixtureBuilding(projection, { x: -124, y: 148 }, 26, 20, 20, '#d2c6b2'),
    fixtureBuilding(projection, { x: -82, y: 126 }, 22, 18, 11, '#e2d7c3'),
    // Noreste.
    fixtureBuilding(projection, { x: 92, y: 94 }, 28, 20, 19, '#d9cebb'),
    fixtureBuilding(projection, { x: 136, y: 114 }, 26, 20, 13, '#e3d8c4'),
    fixtureBuilding(projection, { x: 176, y: 94 }, 24, 22, 22, '#cec4b3'),
    fixtureBuilding(projection, { x: 116, y: 144 }, 28, 20, 15, '#ddd0bc'),
    fixtureBuilding(projection, { x: 160, y: 150 }, 22, 18, 10, '#d4c5ad'),
    fixtureBuilding(projection, { x: 76, y: 132 }, 22, 18, 16, '#e0d5c2'),
    // Sureste.
    fixtureBuilding(projection, { x: 57, y: -64 }, 24, 18, 12, '#d8cdb9'),
    fixtureBuilding(projection, { x: 118, y: -58 }, 24, 18, 16, '#e0d3bd'),
    fixtureBuilding(projection, { x: 146, y: -82 }, 24, 20, 18, '#d1c7b6'),
    fixtureBuilding(projection, { x: 188, y: -66 }, 22, 20, 12, '#d9cebe'),
    // Suroeste.
    fixtureBuilding(projection, { x: -186, y: -152 }, 24, 20, 12, '#dbcfbb'),
    fixtureBuilding(projection, { x: -140, y: -150 }, 24, 18, 16, '#d3c7b4'),
    fixtureBuilding(projection, { x: -92, y: -78 }, 24, 18, 11, '#e2d6c2'),
  ]

  // Río principal (polígono), parques y bosques.
  const riverTop: LocalPoint[] = []
  const riverBottom: LocalPoint[] = []
  for (let x = -230; x <= 230; x += 6) {
    const y = bridgeRiverY(x)
    const half = bridgeRiverHalfWidth(x)
    riverTop.push({ x, y: y + half })
    riverBottom.push({ x, y: y - half })
  }
  const riverPolygon = [...riverTop, ...riverBottom.reverse()]

  const areas: VectorArea[] = [
    fixtureArea(projection, 'water', riverPolygon, 'river', 'river'),
    // Estanque y parque en primer plano sur.
    fixtureArea(
      projection,
      'water',
      ellipseLocal({ x: 32, y: -80 }, 25, 10, 36),
      'pond',
      'pond',
    ),
    fixtureArea(
      projection,
      'park',
      fixtureToLngLat(projection, [
        { x: -38, y: -52 },
        { x: 96, y: -56 },
        { x: 102, y: -102 },
        { x: 70, y: -118 },
        { x: -10, y: -114 },
        { x: -42, y: -92 },
      ]),
      'park',
      'park',
    ),
    fixtureArea(
      projection,
      'landcover',
      fixtureToLngLat(projection, rectLocal({ x: -152, y: -88 }, 82, 50)),
      'wood',
      'forest',
    ),
    // Franja boscosa en el primer plano sur, detrás de la vía férrea.
    fixtureArea(
      projection,
      'landcover',
      fixtureToLngLat(projection, rectLocal({ x: 24, y: -128 }, 230, 48)),
      'wood',
      'forest',
    ),
    // Parque central sur, entre la avenida y el río.
    fixtureArea(
      projection,
      'park',
      fixtureToLngLat(projection, [
        { x: -10, y: 2 },
        { x: 70, y: 2 },
        { x: 82, y: 70 },
        { x: 14, y: 78 },
        { x: -20, y: 45 },
      ]),
      'park',
      'park',
    ),
    // Parque oeste entre el boulevard y el ferrocarril.
    fixtureArea(
      projection,
      'park',
      fixtureToLngLat(projection, [
        { x: -165, y: 38 },
        { x: -70, y: 36 },
        { x: -72, y: 68 },
        { x: -160, y: 86 },
        { x: -178, y: 62 },
      ]),
      'park',
      'park',
    ),
    // Bosque norte detrás del clusters noreste.
    fixtureArea(
      projection,
      'landcover',
      fixtureToLngLat(projection, rectLocal({ x: 30, y: 192 }, 190, 58)),
      'wood',
      'forest',
    ),
    // Arbolado noroeste.
    fixtureArea(
      projection,
      'landcover',
      fixtureToLngLat(projection, rectLocal({ x: -175, y: 186 }, 120, 48)),
      'wood',
      'forest',
    ),
    // Bosque este.
    fixtureArea(
      projection,
      'landcover',
      fixtureToLngLat(projection, rectLocal({ x: 196, y: 15 }, 56, 108)),
      'wood',
      'forest',
    ),
    // Pradera suroeste.
    fixtureArea(
      projection,
      'landcover',
      fixtureToLngLat(projection, rectLocal({ x: -182, y: -92 }, 80, 50)),
      'grass',
      'meadow',
    ),
    // Prado entre río y vía férrea.
    fixtureArea(
      projection,
      'landcover',
      fixtureToLngLat(projection, rectLocal({ x: 115, y: -36 }, 100, 22)),
      'grass',
      'grass',
    ),
  ]

  const terrain = buildFixtureTerrain(projection, 440, 8, ({ x, y }) => {
    const riverDist = y - bridgeRiverY(x)
    const halfWidth = bridgeRiverHalfWidth(x)
    const valley = -6.4 * Math.exp(-(riverDist * riverDist) / (2 * 24 * 24))
    const channel =
      -1.7 *
      Math.exp(
        -(riverDist * riverDist) /
          (2 * (halfWidth * 0.55) * (halfWidth * 0.55)),
      )
    const northHills =
      8.0 * smoothstep((y - 100) / 90) + 2.3 * Math.sin(x / 72)
    const eastRidge = 4.2 * smoothstep((x - 132) / 85)
    const westRidge = 3.0 * smoothstep((-x - 120) / 75)
    const southRise = 2.4 * smoothstep((-y - 125) / 85)
    const rolling = 0.8 * Math.sin(x / 33) * Math.cos(y / 41)
    return valley + channel + northHills + eastRidge + westRidge + southRise + rolling
  })

  return {
    geometry,
    terrain,
    vectors: {
      roads,
      buildings,
      areas,
      waterways: [],
      source: 'fixture',
      tilesLoaded: 0,
    },
  }
}

const roundaboutFixture = buildRoundaboutFixture()
const bridgeFixture = buildBridgeFixture()

export const MANEUVER_3D_SCENARIOS: Scenario[] = [
  {
    id: 'real-turn',
    title: 'Giro a la derecha · datos reales de La Paz',
    subtitle:
      'Ruta, vialidad, edificios y relieve DEM desde OpenFreeMap + Mapzen Terrain Tiles alrededor de Antonio Navarro × Félix Ortega.',
    geometry: realRightTurn,
    vectors: null,
    source: 'tiles',
    options: {
      approachWindowM: 54,
      exitWindowM: 50,
      tiltDeg: 52,
      theme: 'infra',
    },
  },
  {
    id: 'fixture-roundabout',
    title: 'Glorieta · fixture sintético con relieve y arbolado',
    subtitle:
      'Glorieta de cuatro brazos con isla arbolada, parques, estanque, edificios y terreno ondulado.',
    geometry: roundaboutFixture.geometry,
    vectors: roundaboutFixture.vectors,
    terrain: roundaboutFixture.terrain,
    source: 'fixture',
    options: {
      approachWindowM: 44,
      exitWindowM: 27,
      tiltDeg: 46,
      theme: 'infra',
      framePointsLocal: [
        { x: -52, y: -22 },
        { x: 52, y: 68 },
      ],
    },
  },
  {
    id: 'fixture-bridge',
    title: 'Intercambio vial y puente · fixture sintético',
    subtitle:
      'Viaducto sobre río y valle, ramales elevados, ferrocarril, arbolado, edificios y relieve con cámara en perspectiva.',
    geometry: bridgeFixture.geometry,
    vectors: bridgeFixture.vectors,
    terrain: bridgeFixture.terrain,
    source: 'fixture',
    options: {
      approachWindowM: 400,
      exitWindowM: 0,
      contextMeters: 170,
      tiltDeg: 70,
      fovDeg: 52,
      routeHalfWidthM: 1.9,
      theme: 'infra',
    },
  },
]
