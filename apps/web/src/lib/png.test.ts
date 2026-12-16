import { describe, expect, it } from 'vitest'
import { decodePngToRgba, encodeRgbaToPng } from './png'

describe('PNG sin pérdida para teselas DEM', () => {
  it('codifica y decodifica RGBA conservando exactamente los bytes', async () => {
    const width = 9
    const height = 7
    const pixels = new Uint8ClampedArray(width * height * 4)
    for (let index = 0; index < width * height; index += 1) {
      pixels[index * 4] = (index * 37) % 256
      pixels[index * 4 + 1] = (index * 91 + 17) % 256
      pixels[index * 4 + 2] = (index * 53 + 9) % 256
      pixels[index * 4 + 3] = 255
    }
    const encoded = await encodeRgbaToPng(pixels, width, height)
    expect(encoded).not.toBeNull()
    const decoded = await decodePngToRgba(encoded!)
    expect(decoded).not.toBeNull()
    expect(decoded!.width).toBe(width)
    expect(decoded!.height).toBe(height)
    expect(Array.from(decoded!.data)).toEqual(Array.from(pixels))
  })

  it('devuelve null para datos que no son PNG', async () => {
    expect(await decodePngToRgba(new ArrayBuffer(12))).toBeNull()
    const garbage = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0])
    expect(await decodePngToRgba(garbage.buffer)).toBeNull()
  })
})
