import { describe, expect, it } from 'vitest'
import {
  bboxKey,
  containsBBox,
  intersectsBBox,
  padBBox,
  shiftBBox,
} from './poiCache'

describe('caché espacial de lugares', () => {
  it('amplía y desplaza recuadros para precargar zonas', () => {
    const bbox = [-110.4, 24.1, -110.2, 24.2] as const
    const padded = padBBox([...bbox], 0.25)

    expect(padded[0]).toBeCloseTo(-110.45, 6)
    expect(padded[1]).toBeCloseTo(24.075, 6)
    expect(padded[2]).toBeCloseTo(-110.15, 6)
    expect(padded[3]).toBeCloseTo(24.225, 6)
    expect(containsBBox(padded, [...bbox])).toBe(true)
    expect(intersectsBBox(padded, [...bbox])).toBe(true)

    const east = shiftBBox(padded, 'east')
    expect(east[0]).toBeCloseTo(-110.27, 6)
    expect(east[2]).toBeCloseTo(-109.97, 6)
  })

  it('genera claves estables para el mismo recuadro', () => {
    expect(bboxKey([-110.31281, 24.14261, -110.2, 24.2])).toBe(
      bboxKey([-110.31281, 24.14261, -110.2, 24.2]),
    )
  })
})
