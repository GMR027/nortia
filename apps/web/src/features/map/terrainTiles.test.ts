import { describe, expect, it } from 'vitest'
import { decodePngToRgba, encodeRgbaToPng } from '../../lib/png'
import {
  TERRARIUM_TILE_TEMPLATE,
  sanitizeTerrariumDemTile,
  sanitizeTerrariumPixels,
  terrariumTileFromUrl,
} from './terrainTiles'

function setElevation(
  pixels: Uint8ClampedArray,
  pixelIndex: number,
  elevation: number,
) {
  const encoded = Math.round((elevation + 32768) * 256)
  const offset = pixelIndex * 4
  pixels[offset] = (encoded >> 16) & 0xff
  pixels[offset + 1] = (encoded >> 8) & 0xff
  pixels[offset + 2] = encoded & 0xff
  pixels[offset + 3] = 255
}

function getElevation(pixels: Uint8ClampedArray, pixelIndex: number): number {
  const offset = pixelIndex * 4
  return (
    pixels[offset] * 256 +
    pixels[offset + 1] +
    pixels[offset + 2] / 256 -
    32768
  )
}

describe('teselas de relieve', () => {
  it('extrae las coordenadas de la URL del protocolo', () => {
    expect(
      terrariumTileFromUrl('nortia-dem://terrarium/15/6343/14114.png'),
    ).toEqual({ z: 15, x: 6343, y: 14114 })
    expect(terrariumTileFromUrl('https://example.com/algo.png')).toBeNull()
  })

  it('pone a nivel del mar las elevaciones negativas y conserva las positivas', () => {
    const pixels = new Uint8ClampedArray([
      // -16575 m aprox (valor de mar corrupto)
      63, 0, 0, 255,
      // 0 m
      128, 0, 0, 255,
      // 25 m
      128, 25, 0, 255,
      // mar ligeramente negativo (-0.5 m)
      127, 255, 128, 255,
    ])

    expect(sanitizeTerrariumPixels(pixels)).toBe(true)
    expect(Array.from(pixels.slice(0, 4))).toEqual([128, 0, 0, 255])
    expect(Array.from(pixels.slice(4, 8))).toEqual([128, 0, 0, 255])
    expect(Array.from(pixels.slice(8, 12))).toEqual([128, 25, 0, 255])
    expect(Array.from(pixels.slice(12, 16))).toEqual([128, 0, 0, 255])
  })

  it('no modifica teselas que ya están sobre el nivel del mar', () => {
    const pixels = new Uint8ClampedArray([128, 10, 0, 255, 130, 0, 0, 255])
    expect(sanitizeTerrariumPixels(pixels)).toBe(false)
    expect(Array.from(pixels)).toEqual([128, 10, 0, 255, 130, 0, 0, 255])
  })

  it('expone la plantilla del protocolo de relieve', () => {
    expect(TERRARIUM_TILE_TEMPLATE).toBe(
      'nortia-dem://terrarium/{z}/{x}/{y}.png',
    )
  })

  it('recorta picos anómalos del DEM sin erosionar la costa', () => {
    const width = 9
    const height = 9
    const pixels = new Uint8ClampedArray(width * height * 4)
    for (let index = 0; index < width * height; index += 1) {
      setElevation(pixels, index, 20)
    }
    // Pico aislado de +40 m en el centro.
    setElevation(pixels, 4 * width + 4, 60)
    expect(sanitizeTerrariumPixels(pixels, width, height)).toBe(true)
    expect(getElevation(pixels, 4 * width + 4)).toBeCloseTo(20, 1)
    expect(getElevation(pixels, 0)).toBeCloseTo(20, 1)

    // Costa: mar negativo a la izquierda, tierra a 20 m a la derecha.
    const coast = new Uint8ClampedArray(5 * 5 * 4)
    for (let row = 0; row < 5; row += 1) {
      for (let col = 0; col < 5; col += 1) {
        setElevation(coast, row * 5 + col, col < 3 ? -10 : 20)
      }
    }
    expect(sanitizeTerrariumPixels(coast, 5, 5)).toBe(true)
    for (let row = 0; row < 5; row += 1) {
      for (let col = 0; col < 5; col += 1) {
        const expected = col < 3 ? 0 : 20
        expect(getElevation(coast, row * 5 + col)).toBeCloseTo(expected, 1)
      }
    }
  })

  it('sanea teselas DEM recodificando PNG sin pérdida', async () => {
    const width = 9
    const height = 9
    const pixels = new Uint8ClampedArray(width * height * 4)
    for (let index = 0; index < width * height; index += 1) {
      setElevation(pixels, index, index === 0 ? -50 : 15)
    }
    setElevation(pixels, 4 * width + 4, 80)
    const original = await encodeRgbaToPng(pixels, width, height)
    expect(original).not.toBeNull()
    const sanitized = await sanitizeTerrariumDemTile(original!)
    expect(sanitized).toBeInstanceOf(ArrayBuffer)
    const decoded = await decodePngToRgba(sanitized as ArrayBuffer)
    expect(decoded).not.toBeNull()
    expect(getElevation(decoded!.data, 0)).toBeCloseTo(0, 1)
    expect(getElevation(decoded!.data, 4 * width + 4)).toBeCloseTo(15, 1)
    expect(getElevation(decoded!.data, 1)).toBeCloseTo(15, 1)

    // Una tesela limpia se devuelve tal cual, sin recodificar.
    const clean = new Uint8ClampedArray(width * height * 4)
    for (let index = 0; index < width * height; index += 1) {
      setElevation(clean, index, 15)
    }
    const cleanBuffer = await encodeRgbaToPng(clean, width, height)
    expect(await sanitizeTerrariumDemTile(cleanBuffer!)).toBe(cleanBuffer)
  })
})
