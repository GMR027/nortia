import { describe, expect, it } from 'vitest'
import {
  inspectAlpha,
  markerDrawRect,
  validateMarkerDimensions,
  validateMarkerFile,
} from './image'

function alphaPixels(values: number[]): Uint8ClampedArray {
  const data = new Uint8ClampedArray(values.length * 4)
  values.forEach((alpha, index) => {
    data[index * 4 + 3] = alpha
  })
  return data
}

describe('imagen del marcador', () => {
  it('acepta PNG/WebP y rechaza JPEG o archivos demasiado grandes', () => {
    expect(validateMarkerFile({ type: 'image/png', size: 1024 })).toBeNull()
    expect(validateMarkerFile({ type: 'image/webp', size: 1024 })).toBeNull()
    expect(validateMarkerFile({ type: 'image/jpeg', size: 1024 })).toBe(
      'markerType',
    )
    expect(
      validateMarkerFile({ type: 'image/png', size: 2 * 1024 * 1024 + 1 }),
    ).toBe('markerTooLarge')
  })

  it('exige dimensiones entre 64 y 1024 px', () => {
    expect(validateMarkerDimensions(64, 64)).toBeNull()
    expect(validateMarkerDimensions(1024, 1024)).toBeNull()
    expect(validateMarkerDimensions(63, 64)).toBe('markerDimensions')
    expect(validateMarkerDimensions(64, 1025)).toBe('markerDimensions')
    expect(validateMarkerDimensions(Number.NaN, 128)).toBe(
      'markerDimensions',
    )
  })

  it('detecta transparencia y descarta imágenes totalmente vacías', () => {
    expect(inspectAlpha(alphaPixels([255, 255, 255]))).toEqual({
      hasAlpha: false,
      hasVisible: true,
    })
    expect(inspectAlpha(alphaPixels([255, 0, 255]))).toEqual({
      hasAlpha: true,
      hasVisible: true,
    })
    expect(inspectAlpha(alphaPixels([0, 0, 0]))).toEqual({
      hasAlpha: true,
      hasVisible: false,
    })
  })

  it('centra la imagen manteniendo la proporción en 256 × 256', () => {
    expect(markerDrawRect(512, 256)).toEqual({
      x: 0,
      y: 64,
      width: 256,
      height: 128,
    })
    expect(markerDrawRect(64, 64)).toEqual({
      x: 0,
      y: 0,
      width: 256,
      height: 256,
    })
  })
})
