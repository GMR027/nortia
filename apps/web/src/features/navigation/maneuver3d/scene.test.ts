import { describe, expect, it } from 'vitest'
import {
  MANEUVER_3D_SCENARIOS,
} from './samples'
import { prepareManeuverScene } from './scene'

const roundabout = MANEUVER_3D_SCENARIOS.find(
  (scenario) => scenario.id === 'fixture-roundabout',
)!
const bridge = MANEUVER_3D_SCENARIOS.find(
  (scenario) => scenario.id === 'fixture-bridge',
)!

describe('escena 3D de maniobra', () => {
  it('prepara la glorieta sintética con vialidad, isla y ruta orientada', () => {
    const scene = prepareManeuverScene(
      roundabout.geometry,
      roundabout.vectors!,
      roundabout.options,
    )
    expect(scene.kind).toBe('roundabout')
    expect(scene.roads.length).toBe(5)
    expect(scene.areas).toHaveLength(1)
    expect(scene.route.arrow).toHaveLength(3)
    // La salida de la glorieta sale hacia la derecha (+X).
    expect(scene.route.arrowTip.x).toBeGreaterThan(30)
    expect(scene.route.arrowTip.y).toBeCloseTo(22, 1)
    // La ruta entra por abajo, por lo que la extensión queda en Y negativa.
    expect(scene.route.ribbon[0].y).toBeLessThan(-40)
    expect(scene.options.routeHalfWidthM).toBeGreaterThan(1)
  })

  it('prepara el puente con foco centrado en el tramo y edificios extruidos', () => {
    const scene = prepareManeuverScene(
      bridge.geometry,
      bridge.vectors!,
      bridge.options,
    )
    expect(scene.kind).toBe('bridge')
    expect(scene.roads.length).toBe(2)
    expect(scene.buildings.length).toBe(2)
    expect(scene.focus.x).toBeLessThan(0)
    expect(scene.focus.y).toBeLessThan(0)
    expect(scene.buildings.every((building) => building.height > 5)).toBe(true)
    expect(scene.frameHalfExtent).toBeGreaterThan(40)
  })

  it('respeta opciones de ventana y permite escena solo de ruta', () => {
    const scene = prepareManeuverScene(
      roundabout.geometry,
      {
        roads: [],
        buildings: [],
        areas: [],
      },
      {
        includeSurroundingRoads: false,
        includeBuildings: false,
        includeAreas: false,
        approachWindowM: 20,
        exitWindowM: 15,
        routeHalfWidthM: 2,
      },
    )
    expect(scene.roads).toHaveLength(0)
    expect(scene.buildings).toHaveLength(0)
    expect(scene.areas).toHaveLength(0)
    expect(scene.options.routeHalfWidthM).toBe(2)
    expect(scene.stats.roads).toBe(0)
  })
})
