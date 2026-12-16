import { describe, expect, it } from 'vitest'
import type { ManeuverSceneGeometry } from '../maneuverMap'
import { MANEUVER_3D_SCENARIOS } from './samples'
import {
  prepareManeuverScene,
  sampleLocalTerrain,
} from './scene'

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
      roundabout.terrain,
    )
    expect(scene.kind).toBe('roundabout')
    expect(scene.roads.length).toBe(5)
    expect(scene.buildings.length).toBe(10)
    expect(scene.areas.length).toBeGreaterThan(4)
    expect(scene.areas.some((area) => area.kind === 'water')).toBe(true)
    expect(scene.areas.some((area) => area.kind === 'landcover')).toBe(true)
    expect(scene.route.arrow).toHaveLength(3)
    // La salida de la glorieta sale hacia la derecha (+X).
    expect(scene.route.arrowTip.x).toBeGreaterThan(30)
    expect(scene.route.arrowTip.y).toBeCloseTo(22, 1)
    // La ruta entra por abajo, por lo que la extensión queda en Y negativa.
    expect(scene.route.ribbon[0].y).toBeLessThan(-40)
    expect(scene.options.routeHalfWidthM).toBeGreaterThan(1)
    // El DEM sintético produce relieve real y las vialidades se densifican.
    expect(scene.terrain.source).toBe('synthetic')
    expect(scene.terrain.maxHeight - scene.terrain.minHeight).toBeGreaterThan(2)
    expect(scene.roads.every((road) => road.points.length > 2)).toBe(true)
  })

  it('prepara el intercambio con puente, río, ramales, ferrocarril y relieve', () => {
    const scene = prepareManeuverScene(
      bridge.geometry,
      bridge.vectors!,
      bridge.options,
      bridge.terrain,
    )
    expect(scene.kind).toBe('bridge')
    expect(scene.roads.length).toBe(8)
    expect(scene.roads.some((road) => road.brunnel === 'bridge')).toBe(true)
    expect(scene.roads.some((road) => road.roadClass === 'rail')).toBe(true)
    expect(scene.buildings.length).toBe(16)
    expect(scene.areas.length).toBeGreaterThan(8)
    expect(scene.buildings.every((building) => building.height > 5)).toBe(true)
    expect(scene.frameHalfExtent).toBeGreaterThan(40)
    expect(scene.terrain.source).toBe('synthetic')
    expect(scene.terrain.minHeight).toBeLessThan(-3)
    expect(scene.terrain.maxHeight).toBeGreaterThan(3)
    const water = scene.areas.filter((area) => area.kind === 'water')
    expect(water.length).toBe(2)
    expect(water.every((area) => (area.waterLevel ?? 0) < 0)).toBe(true)
    // El terreno bajo el río queda por debajo del espejo de agua.
    const river = water[0]
    const sample = river.rings[0][0]
    expect(sampleLocalTerrain(scene.terrain, sample)).toBeLessThanOrEqual(
      (river.waterLevel ?? 0) + 0.01,
    )
  })

  it('mantiene el encuadre cerca de la acción en carriles/rampas largas', () => {
    // Simula una maniobra de carriles/rampa que termina 300 m después de
    // empezar, como ocurre con rutas reales de Valhalla.
    const route = []
    for (let distance = 0; distance <= 700; distance += 10) {
      route.push({
        lng: -110.3128,
        lat: 24.14 + distance / 111_195,
        distance,
      })
    }
    const geometry: ManeuverSceneGeometry = {
      id: 'long-lanes',
      kind: 'lanes',
      route,
      actionDistance: 300,
      endDistance: 600,
      approachBearing: 0,
    }
    const scene = prepareManeuverScene(geometry, {
      roads: [],
      buildings: [],
      areas: [],
    })
    expect(scene.frameHalfExtent).toBeLessThan(75)
    expect(scene.route.endDistance - scene.route.startDistance).toBeLessThan(115)
    const ys = scene.route.core.map((point) => point.y)
    expect(Math.max(...ys)).toBeLessThan(75)
    expect(Math.min(...ys)).toBeGreaterThan(-75)
    // La glorieta conserva el tramo completo del anillo.
    const ringRoute = []
    for (let distance = 0; distance <= 420; distance += 10) {
      ringRoute.push({
        lng: -110.3128 + distance / 101_000,
        lat: 24.14,
        distance,
      })
    }
    const ringScene = prepareManeuverScene(
      {
        ...geometry,
        id: 'roundabout-span',
        kind: 'roundabout',
        route: ringRoute,
        actionDistance: 100,
        endDistance: 180,
      },
      { roads: [], buildings: [], areas: [] },
    )
    expect(ringScene.route.endDistance).toBeGreaterThanOrEqual(180)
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
    expect(scene.options.theme).toBe('infra')
    expect(scene.terrain.source).toBe('flat')
    expect(scene.stats.roads).toBe(0)
    expect(scene.stats.trees).toBe(0)
  })
})
