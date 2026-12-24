import { describe, expect, it } from 'vitest'
import type { JunctionCandidate } from './junctionView'
import type { NavigationRoute } from './navigation'
import {
  buildManeuverSceneGeometry,
  buildProjectedManeuverScene,
  fitManeuverCamera,
  maneuverProgressFraction,
  projectPointOnRoute,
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
