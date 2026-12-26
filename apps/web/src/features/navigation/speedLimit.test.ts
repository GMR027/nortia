import { describe, expect, it } from 'vitest'
import type { NavigationRoute } from './navigation'
import { buildSpeedLimits, isOverLimit, speedLimitAt } from './speedLimit'

const route: NavigationRoute = {
  coordinates: Array.from({ length: 7 }, (_, index) => [0, index]),
  cumulative: [0, 100, 200, 300, 300, 400, 500],
  totalDistance: 500,
  totalTime: 60,
  legs: [
    { index: 0, startIndex: 0, endIndex: 3, startDistance: 0, endDistance: 300 },
    { index: 1, startIndex: 4, endIndex: 6, startDistance: 300, endDistance: 500 },
  ],
  maneuvers: [],
}

describe('límites de velocidad', () => {
  it('ubica los tramos, une los iguales y deja huecos sin dato', () => {
    const spans = buildSpeedLimits(route, [
      [
        { begin_shape_index: 0, end_shape_index: 1, speed_limit: 60 },
        { begin_shape_index: 1, end_shape_index: 2, speed_limit: 60 },
        { begin_shape_index: 2, end_shape_index: 3 },
      ],
      [{ begin_shape_index: 1, end_shape_index: 2, speed_limit: 80 }],
    ])

    expect(spans).toEqual([
      { beginDistance: 0, endDistance: 200, limit: 60 },
      { beginDistance: 400, endDistance: 500, limit: 80 },
    ])
    expect(speedLimitAt(spans, 0)).toBe(60)
    expect(speedLimitAt(spans, 199)).toBe(60)
    expect(speedLimitAt(spans, 250)).toBeNull()
    expect(speedLimitAt(spans, 450)).toBe(80)
    expect(speedLimitAt([], 10)).toBeNull()
  })

  it('no inventa un límite con valores vacíos o ilógicos', () => {
    for (const speed_limit of ['unlimited', null, 0, 255, Number.NaN]) {
      expect(
        buildSpeedLimits(route, [
          [{ begin_shape_index: 0, end_shape_index: 1, speed_limit }],
        ]),
      ).toEqual([])
    }
  })

  it('avisa solo al pasar del margen', () => {
    expect(isOverLimit(65, 60)).toBe(false)
    expect(isOverLimit(66, 60)).toBe(true)
    expect(isOverLimit(150, null)).toBe(false)
  })
})
