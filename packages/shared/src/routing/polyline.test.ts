import { describe, expect, it } from 'vitest'
import { decodeValhallaShape } from './polyline'

// Forma real de Valhalla para Centro → Malecón en La Paz.
const shape =
  'ypp`m@lv}kqEaEuEmMaNsGoGsIgIoToQ_VwRgXuSuZiU{Z_VsXcTe[}U{[uUut@{j@g^mXiTsOox@om@sw@gm@yY}To\\wVup@}f@yu@ok@gs@aj@gu@}k@ch@xw@u\\uX}t@mm@iu@cj@qh@fz@gh@xy@yh@tz@yg@by@kh@|y@mh@`z@eh@vy@kHjL'

describe('decodeValhallaShape', () => {
  it('convierte la forma de Valhalla a [lng, lat]', () => {
    const coordinates = decodeValhallaShape(shape)

    expect(coordinates.length).toBeGreaterThan(5)
    expect(coordinates[0]?.[0]).toBeCloseTo(-110.3128, 2)
    expect(coordinates[0]?.[1]).toBeCloseTo(24.1426, 2)
    expect(coordinates.at(-1)?.[0]).toBeCloseTo(-110.309, 2)
    expect(coordinates.at(-1)?.[1]).toBeCloseTo(24.162, 2)
  })

  it('devuelve una lista vacía si no hay forma', () => {
    expect(decodeValhallaShape('')).toEqual([])
  })
})
