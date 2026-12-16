import { describe, expect, it } from 'vitest'
import type { ManeuverSceneGeometry } from '../maneuverMap'
import {
  locateVehicleOnProjectedPath,
  maneuver3DCaptureKey,
  maneuver3DRenderOptions,
  parseTileCoordinates,
  resolve3DRenderRequest,
  resolveJunctionSceneRenderer,
} from './capturePlan'

const geometry: ManeuverSceneGeometry = {
  id: 'giro-1',
  kind: 'turn',
  route: [
    { lng: -110.31, lat: 24.14, distance: 0 },
    { lng: -110.309, lat: 24.141, distance: 120 },
  ],
  actionDistance: 80,
  endDistance: 80,
  approachBearing: 0,
}

describe('plan de captura 3D para la app', () => {
  it('construye una clave estable que distingue red y tamaño', () => {
    expect(maneuver3DCaptureKey(geometry, true, 400.4, 300.6)).toBe(
      'giro-1:online:400x301:3d',
    )
    expect(maneuver3DCaptureKey(geometry, false, 400, 300)).toBe(
      'giro-1:offline:400x300:3d',
    )
    expect(maneuver3DCaptureKey(geometry, true, 40, 40)).toBe('')
  })

  it('extrae coordenadas de teselas de OpenFreeMap, Terrarium y nortia://', () => {
    expect(
      parseTileCoordinates(
        'https://tiles.openfreemap.org/planet/20261214_190122_pt/14/3171/7059.pbf',
      ),
    ).toEqual({ z: 14, x: 3171, y: 7059 })
    expect(
      parseTileCoordinates(
        'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/14/3171/7059.png',
      ),
    ).toEqual({ z: 14, x: 3171, y: 7059 })
    expect(parseTileCoordinates('nortia://vector/13/1585/3529')).toEqual({
      z: 13,
      x: 1585,
      y: 3529,
    })
    expect(parseTileCoordinates('https://example.test/{z}/{x}/{y}.png')).toBeNull()
    expect(parseTileCoordinates('https://example.test/14/99999/1.pbf')).toBeNull()
  })

  it('limita el tamaño del lienzo manteniendo el DPR razonable', () => {
    const preview = resolve3DRenderRequest(400, 300, 2)
    expect(preview).toEqual({ width: 400, height: 300, pixelRatio: 2 })

    const fullscreen = resolve3DRenderRequest(1600, 1200, 3)
    expect(fullscreen.width).toBe(900)
    expect(fullscreen.height).toBe(675)
    expect(fullscreen.pixelRatio).toBeLessThanOrEqual(1.78)
    expect(fullscreen.width * fullscreen.pixelRatio).toBeLessThanOrEqual(1600)

    const lowDpr = resolve3DRenderRequest(640, 640, 0.75)
    expect(lowDpr.pixelRatio).toBe(1)
  })

  it('interpola el vehículo sobre la ruta proyectada y calcula su rumbo', () => {
    const path = [
      { distance: 100, x: 0, y: 10 },
      { distance: 110, x: 20, y: 10 },
      { distance: 120, x: 20, y: 40 },
    ]
    expect(locateVehicleOnProjectedPath([], 100)).toBeNull()
    expect(locateVehicleOnProjectedPath([path[0]], 100)).toEqual({
      x: 0,
      y: 10,
      angle: 0,
    })
    const right = locateVehicleOnProjectedPath(path, 105)!
    expect(right.x).toBeCloseTo(10, 5)
    expect(right.y).toBeCloseTo(10, 5)
    expect(right.angle).toBeCloseTo(90, 5)
    const down = locateVehicleOnProjectedPath(path, 115)!
    expect(down.x).toBeCloseTo(20, 5)
    expect(down.y).toBeCloseTo(25, 5)
    expect(down.angle).toBeCloseTo(180, 5)
    // Fuera de rango se queda en los extremos de la ruta visible.
    expect(locateVehicleOnProjectedPath(path, 0)).toMatchObject({ x: 0, y: 10 })
    expect(locateVehicleOnProjectedPath(path, 999)).toMatchObject({
      x: 20,
      y: 40,
    })
  })

  it('prioriza la lámina 3D y conserva la lógica actual del motor 2D', () => {
    expect(
      resolveJunctionSceneRenderer({
        hasScene: true,
        capture3D: true,
        capture2D: true,
        failed2D: false,
      }),
    ).toBe('3d')
    expect(
      resolveJunctionSceneRenderer({
        hasScene: true,
        capture3D: false,
        capture2D: true,
        failed2D: false,
      }),
    ).toBe('map')
    expect(
      resolveJunctionSceneRenderer({
        hasScene: true,
        capture3D: false,
        capture2D: false,
        failed2D: false,
      }),
    ).toBe('loading')
    // Si el 3D falla y el 2D también, queda JunctionScene de respaldo.
    expect(
      resolveJunctionSceneRenderer({
        hasScene: true,
        capture3D: false,
        capture2D: false,
        failed2D: true,
      }),
    ).toBe('fallback')
    expect(
      resolveJunctionSceneRenderer({
        hasScene: false,
        capture3D: false,
        capture2D: false,
        failed2D: false,
      }),
    ).toBe('fallback')
  })

  it('usa más contexto en puentes y túneles que en giros', () => {
    expect(maneuver3DRenderOptions(geometry)).toEqual({
      theme: 'infra',
      camera: 'auto',
      contextMeters: 100,
    })
    expect(
      maneuver3DRenderOptions({ ...geometry, kind: 'bridge' }).contextMeters,
    ).toBe(150)
    expect(
      maneuver3DRenderOptions({ ...geometry, kind: 'tunnel' }).contextMeters,
    ).toBe(150)
  })
})
