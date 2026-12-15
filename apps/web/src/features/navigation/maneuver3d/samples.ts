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

// ── Fixtures sintéticas para glorieta y puente ──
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

function buildRoundaboutFixture(): {
  geometry: ManeuverSceneGeometry
  vectors: ManeuverVectorData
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

  const ringRoad = fixtureToLngLat(
    projection,
    circleLocal(ringCenter, ringRadius, 64),
  )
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
    {
      roadClass: 'secondary',
      points: ringRoad,
      brunnel: null,
      layer: 0,
      ramp: false,
    },
    ...armsLocal.map((arm) => ({
      roadClass: 'secondary' as RoadClass,
      points: fixtureToLngLat(projection, arm),
      brunnel: null,
      layer: 0,
      ramp: false,
    })),
  ]
  const areas: VectorArea[] = [
    {
      kind: 'park',
      rings: [
        fixtureToLngLat(
          projection,
          circleLocal(ringCenter, ringRadius - 6.2, 48),
        ),
      ],
    },
  ]
  return {
    geometry,
    vectors: {
      roads,
      buildings: [],
      areas,
      source: 'fixture',
      tilesLoaded: 0,
    },
  }
}

function buildBridgeFixture(): {
  geometry: ManeuverSceneGeometry
  vectors: ManeuverVectorData
} {
  const projection = createRouteUpProjection(FIXTURE_ORIGIN, 0)
  const routeLocal: LocalPoint[] = [
    { x: -72, y: -72 },
    { x: -62, y: -44 },
    { x: -45, y: -18 },
    { x: -22, y: 0 },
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

  const groundRoadLocal: LocalPoint[] = [
    { x: -170, y: -8 },
    { x: -120, y: 0 },
    { x: -70, y: 10 },
    { x: -25, y: 15 },
    { x: 20, y: 18 },
    { x: 65, y: 26 },
    { x: 110, y: 28 },
    { x: 155, y: 20 },
    { x: 190, y: 6 },
  ]
  const sideRoadLocal: LocalPoint[] = [
    { x: -110, y: -42 },
    { x: -65, y: -32 },
    { x: -25, y: -20 },
    { x: 18, y: -10 },
    { x: 62, y: -4 },
    { x: 108, y: -8 },
    { x: 155, y: -22 },
  ]
  const rampLocal: LocalPoint[] = [
    { x: -185, y: 36 },
    { x: -130, y: 34 },
    { x: -80, y: 30 },
    { x: -35, y: 28 },
    { x: 10, y: 36 },
    { x: 45, y: 52 },
    { x: 70, y: 76 },
    { x: 86, y: 108 },
    { x: 96, y: 140 },
  ]
  const roads: VectorRoad[] = [
    {
      roadClass: 'primary',
      points: fixtureToLngLat(projection, groundRoadLocal),
      brunnel: null,
      layer: 0,
      ramp: false,
    },
    {
      roadClass: 'tertiary',
      points: fixtureToLngLat(projection, sideRoadLocal),
      brunnel: null,
      layer: 0,
      ramp: false,
    },
    {
      roadClass: 'secondary',
      points: fixtureToLngLat(projection, rampLocal),
      brunnel: null,
      layer: 0,
      ramp: true,
    },
  ]
  const buildings: VectorBuilding[] = [
    {
      rings: [
        fixtureToLngLat(projection, [
          { x: 24, y: -34 },
          { x: 48, y: -34 },
          { x: 48, y: -18 },
          { x: 24, y: -18 },
        ]),
      ],
      height: 14,
      minHeight: 0,
    },
    {
      rings: [
        fixtureToLngLat(projection, [
          { x: -108, y: 56 },
          { x: -78, y: 56 },
          { x: -78, y: 80 },
          { x: -108, y: 80 },
        ]),
      ],
      height: 18,
      minHeight: 0,
    },
  ]
  return {
    geometry,
    vectors: {
      roads,
      buildings,
      areas: [],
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
      'Ruta y vialidad desde teselas vectoriales de OpenFreeMap alrededor de Antonio Navarro × Félix Ortega.',
    geometry: realRightTurn,
    vectors: null,
    source: 'tiles',
    options: {
      approachWindowM: 54,
      exitWindowM: 50,
      tiltDeg: 34,
    },
  },
  {
    id: 'fixture-roundabout',
    title: 'Glorieta · fixture sintético',
    subtitle:
      'Glorieta de cuatro brazos con anillo, isla central, salida 2 y ruta ámbar.',
    geometry: roundaboutFixture.geometry,
    vectors: roundaboutFixture.vectors,
    source: 'fixture',
    options: {
      approachWindowM: 44,
      exitWindowM: 27,
      tiltDeg: 17,
      framePointsLocal: [
        { x: -42, y: -14 },
        { x: 42, y: 62 },
      ],
    },
  },
  {
    id: 'fixture-bridge',
    title: 'Puente elevado · fixture sintético',
    subtitle:
      'Puente con tablero, pilas, vialidad inferior y ruta ámbar sobre el cruce.',
    geometry: bridgeFixture.geometry,
    vectors: bridgeFixture.vectors,
    source: 'fixture',
    options: {
      approachWindowM: 400,
      exitWindowM: 0,
      tiltDeg: 58,
      routeHalfWidthM: 1.9,
    },
  },
]


