import { describe, expect, it } from 'vitest'
import {
  TERRARIUM_TILE_TEMPLATE,
  sanitizeTerrariumPixels,
  terrariumTileFromUrl,
} from './terrainTiles'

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
})
