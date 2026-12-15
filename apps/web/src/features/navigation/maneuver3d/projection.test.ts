import { describe, expect, it } from 'vitest'
import {
  createRouteUpProjection,
  routePointAtDistance,
  sliceRouteWindow,
} from './projection'
import type { ManeuverRoutePoint } from '../maneuverMap'

const route: ManeuverRoutePoint[] = [
  { lng: -110.313, lat: 24.142, distance: 0 },
  { lng: -110.313, lat: 24.143, distance: 111 },
  { lng: -110.312, lat: 24.143, distance: 212 },
]

describe('proyección local de maniobra 3D', () => {
  it('orienta la aproximación hacia arriba y la derecha hacia +X', () => {
    const projection = createRouteUpProjection(
      { lng: -110.313, lat: 24.143 },
      0,
    )
    const ahead = projection.project(-110.313, 24.144)
    const right = projection.project(-110.312, 24.143)

    expect(ahead.y).toBeGreaterThan(100)
    expect(Math.abs(ahead.x)).toBeLessThan(0.1)
    expect(right.x).toBeGreaterThan(90)
    expect(Math.abs(right.y)).toBeLessThan(0.1)
  })

  it('gira el plano según el rumbo de aproximación', () => {
    const projection = createRouteUpProjection(
      { lng: -110.313, lat: 24.143 },
      90,
    )
    // Rumbo este: avanzar al este debe apuntar hacia arriba.
    const ahead = projection.project(-110.312, 24.143)
    expect(ahead.y).toBeGreaterThan(90)
    expect(Math.abs(ahead.x)).toBeLessThan(0.5)
  })

  it('ida y vuelta conserva coordenadas', () => {
    const projection = createRouteUpProjection(
      { lng: -110.313, lat: 24.143 },
      35,
    )
    const point = { x: 42.5, y: -18.25 }
    const [lng, lat] = projection.unproject(point)
    const roundTrip = projection.project(lng, lat)
    expect(roundTrip.x).toBeCloseTo(point.x, 4)
    expect(roundTrip.y).toBeCloseTo(point.y, 4)
  })

  it('interpola puntos y recorta la ventana de la ruta', () => {
    expect(routePointAtDistance(route, 55.5)?.lat).toBeCloseTo(24.1425, 4)
    const window = sliceRouteWindow(route, 50, 180)
    expect(window[0].distance).toBe(50)
    expect(window[window.length - 1].distance).toBe(180)
    expect(window.every((point) => Number.isFinite(point.lng))).toBe(true)
  })
})
