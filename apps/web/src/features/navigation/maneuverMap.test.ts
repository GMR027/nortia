import { describe, expect, it } from 'vitest'
import type { JunctionCandidate } from './junctionView'
import type { NavigationRoute } from './navigation'
import {
  buildManeuverSceneGeometry,
  buildProjectedManeuverScene,
  captureFitsFrame,
  fitManeuverCamera,
  maneuverCaptureKey,
  maneuverProgressFraction,
  maneuverStage,
  nextManeuverStage,
  projectPointOnRoute,
  stageApproachMeters,
} from './maneuverMap'

function routeFixture(): NavigationRoute {
  const coordinates: NavigationRoute['coordinates'] = [
    [-110.3125, 24.141],
    [-110.3125, 24.14235],
    [-110.3117, 24.14235],
  ]
  return {
    coordinates,
    cumulative: [0, 150, 231],
    totalDistance: 231,
    totalTime: 60,
    legs: [
      {
        index: 0,
        startIndex: 0,
        endIndex: 2,
        startDistance: 0,
        endDistance: 231,
      },
    ],
    maneuvers: [
      {
        id: '0-0-1',
        type: 10,
        instruction: 'Gira a la derecha.',
        verbal: '',
        legIndex: 0,
        beginIndex: 1,
        endIndex: 2,
        beginDistance: 150,
        endDistance: 231,
        time: 30,
        streetName: 'Calle Nevada',
      },
    ],
  }
}

function candidateFixture(): JunctionCandidate {
  const route = routeFixture()
  return {
    id: 'maneuver-0-0-1',
    kind: 'turn',
    distance: 50,
    distanceMode: 'ahead',
    instruction: 'Gira a la derecha.',
    direction: 'right',
    maneuver: route.maneuvers[0],
  }
}

describe('motor de mapa de maniobra', () => {
  it('recorta la ruta alrededor del giro y orienta la aproximación', () => {
    const route = routeFixture()
    const geometry = buildManeuverSceneGeometry(candidateFixture(), route)

    expect(geometry).not.toBeNull()
    expect(geometry!.actionDistance).toBe(150)
    expect(geometry!.route.length).toBeGreaterThanOrEqual(3)
    expect(geometry!.route[0].distance).toBe(0)
    expect(geometry!.route.at(-1)?.distance).toBe(231)
    expect(geometry!.approachBearing).toBeCloseTo(0, 3)
  })

  it('encuadra el giro aunque la siguiente maniobra esté a kilómetros', () => {
    const route: NavigationRoute = {
      ...routeFixture(),
      coordinates: [
        [-105.08, 40.16],
        [-105.08, 40.1645],
        [-105.005, 40.1645],
      ],
      cumulative: [0, 500, 6900],
      totalDistance: 6900,
    }
    const at = (type: number, endDistance: number) => {
      const candidate = candidateFixture()
      return buildManeuverSceneGeometry(
        {
          ...candidate,
          maneuver: { ...candidate.maneuver!, type, beginDistance: 500, endDistance },
        },
        route,
      )!
    }

    const turn = at(10, 6900)
    expect(turn.route.at(-1)!.distance).toBeLessThanOrEqual(625)
    const camera = fitManeuverCamera(turn, 1000, 708)
    expect(camera.zoom).toBeGreaterThan(16.5)
    expect(camera.center[0]).toBeCloseTo(-105.08, 2)

    // La glorieta conserva su recorrido hasta la salida.
    expect(at(26, 590).route.at(-1)!.distance).toBeCloseTo(715, 0)
  })

  it('calcula una cámara route-up con zoom urbano y el giro en el encuadre', () => {
    const route = routeFixture()
    const geometry = buildManeuverSceneGeometry(candidateFixture(), route)!
    const camera = fitManeuverCamera(geometry, 520, 620)

    expect(camera.bearing).toBeCloseTo(0, 3)
    expect(camera.zoom).toBeGreaterThan(15)
    expect(camera.zoom).toBeLessThanOrEqual(18.8)
    expect(camera.center[0]).toBeCloseTo(-110.3121, 2)
    expect(camera.center[1]).toBeGreaterThan(24.141)
    expect(camera.center[1]).toBeLessThan(24.1425)
  })

  it('proyecta ruta, vértice y flecha final en coordenadas de la captura', () => {
    const route = routeFixture()
    const geometry = buildManeuverSceneGeometry(candidateFixture(), route)!
    const projected = buildProjectedManeuverScene(
      geometry,
      (lng, lat) => ({
        x: (lng + 110.3125) * 100_000,
        y: (24.1424 - lat) * 100_000,
      }),
      500,
      600,
    )

    expect(projected.route.length).toBe(geometry.route.length)
    expect(projected.routePath.startsWith('M ')).toBe(true)
    expect(projected.actionPoint).not.toBeNull()
    expect(projected.arrow.angle).toBeCloseTo(90, 0)
    expect(projected.viewWidth).toBe(500)
    expect(projected.viewHeight).toBe(600)
  })

  it('interpola el vehículo sobre la ruta proyectada', () => {
    const route = [
      { x: 0, y: 100, distance: 0 },
      { x: 0, y: 0, distance: 100 },
    ]
    expect(projectPointOnRoute(route, 50)).toEqual({
      x: 0,
      y: 50,
      angle: 0,
    })
    expect(projectPointOnRoute(route, -10)).toEqual({
      x: 0,
      y: 100,
      angle: 0,
    })
  })

  it('calcula la fracción de la barra de aproximación', () => {
    expect(maneuverProgressFraction(200, 200)).toBe(1)
    expect(maneuverProgressFraction(50, 200)).toBeCloseTo(0.25)
    expect(maneuverProgressFraction(-10, 200)).toBe(0)
    expect(maneuverProgressFraction(500, 200)).toBe(1)
    expect(maneuverProgressFraction(10, 0)).toBe(0)
  })
})

describe('etapas del acercamiento', () => {
  it('cambia de etapa según la distancia', () => {
    expect(maneuverStage(900, 1000)).toBe('far')
    expect(maneuverStage(261, 1000)).toBe('far')
    expect(maneuverStage(260, 1000)).toBe('mid')
    expect(maneuverStage(90, 1000)).toBe('near')
    expect(nextManeuverStage('far')).toBe('mid')
    expect(nextManeuverStage('near')).toBeNull()
  })

  it('no retrocede aunque el GPS oscile', () => {
    expect(maneuverStage(95, 200, 'near')).toBe('near')
    expect(maneuverStage(280, 1000, 'mid')).toBe('mid')
    expect(maneuverStage(80, 200, 'mid')).toBe('near')
  })

  it('omite etapas que durarían solo unos metros', () => {
    expect(maneuverStage(300, 300)).toBe('mid')
    expect(maneuverStage(100, 100)).toBe('near')
  })

  it('el auto siempre cabe en la escena al entrar en cada etapa', () => {
    for (const lead of [100, 150, 200, 300, 400, 700, 1000]) {
      for (let distance = lead; distance > 0; distance -= 5) {
        const approach = stageApproachMeters(maneuverStage(distance, lead), lead)
        expect(approach).toBeGreaterThan(distance)
      }
    }
  })

  it('con 1000 m de antelación la ruta visible cabe en el recuadro', () => {
    const route: NavigationRoute = {
      ...routeFixture(),
      coordinates: [
        [-105.08, 40.15],
        [-105.08, 40.1645],
        [-105.005, 40.1645],
      ],
      cumulative: [0, 1612, 8000],
      totalDistance: 8000,
    }
    const base = candidateFixture()
    const candidate: JunctionCandidate = {
      ...base,
      maneuver: { ...base.maneuver!, beginDistance: 1612, endDistance: 8000 },
    }
    const far = buildManeuverSceneGeometry(candidate, route, 'far', 1000)!
    const near = buildManeuverSceneGeometry(candidate, route, 'near', 1000)!
    expect(far.route[0].distance).toBeLessThanOrEqual(612)
    expect(far.groupId).toBe(near.groupId)
    expect(far.id).not.toBe(near.id)

    const height = 230
    const camera = fitManeuverCamera(far, 380, height)
    const metersPerPixel =
      (40_075_016.686 * Math.cos((40.15 * Math.PI) / 180)) /
      (512 * 2 ** camera.zoom)
    expect(1018 / metersPerPixel).toBeLessThan(height)
    expect(fitManeuverCamera(near, 380, height).zoom).toBeGreaterThan(
      camera.zoom + 1.5,
    )
  })

  it('al acercarse a un túnel encuadra su entrada', () => {
    const surface = {
      kind: 'tunnel' as const,
      beginIndex: 1,
      endIndex: 2,
      beginDistance: 150,
      endDistance: 231,
    }
    const candidate: JunctionCandidate = {
      id: 'surface-tunnel-1-2',
      kind: 'tunnel',
      distance: 120,
      distanceMode: 'ahead',
      instruction: '',
      direction: 'straight',
      surface,
    }
    const ahead = buildManeuverSceneGeometry(candidate, routeFixture(), 'mid')!
    expect(ahead.route[0].distance).toBe(0)
    expect(ahead.actionDistance).toBe(150)
    const inside = buildManeuverSceneGeometry(
      { ...candidate, distanceMode: 'inside' },
      routeFixture(),
      null,
    )!
    expect(inside.actionDistance).toBe(231)
  })

  it('separa las capturas de día, noche y sin conexión', () => {
    const geometry = buildManeuverSceneGeometry(
      candidateFixture(),
      routeFixture(),
    )!
    const base = { geometry, online: true, night: false, width: 300, height: 200 }
    const keys = new Set([
      maneuverCaptureKey(base),
      maneuverCaptureKey({ ...base, night: true }),
      maneuverCaptureKey({ ...base, online: false }),
      maneuverCaptureKey({ ...base, width: 301 }),
    ])
    expect(keys.size).toBe(4)
  })

  it('reutiliza capturas de tamaño parecido y descarta las muy distintas', () => {
    expect(
      captureFitsFrame({ width: 401, height: 452 }, { width: 399, height: 423 }),
    ).toBe(true)
    expect(
      captureFitsFrame({ width: 400, height: 450 }, { width: 1280, height: 400 }),
    ).toBe(false)
    expect(
      captureFitsFrame({ width: 200, height: 200 }, { width: 400, height: 400 }),
    ).toBe(false)
  })
})
