import { describe, expect, it } from 'vitest'
import type { ManeuverSceneGeometry } from '../maneuverMap'
import {
  buildTerrainGrid,
  createFlatTerrain,
  decodeTerrariumRgba,
  fetchManeuverTerrain,
  sampleTerrainElevation,
} from './terrain'

function terrariumPixel(elevation: number): [number, number, number, number] {
  const encoded = Math.round((elevation + 32768) * 256)
  return [
    (encoded >> 16) & 0xff,
    (encoded >> 8) & 0xff,
    encoded & 0xff,
    255,
  ]
}

const geometry: ManeuverSceneGeometry = {
  id: 'terrain-test',
  kind: 'turn',
  route: [
    { lng: -110.31328, lat: 24.14374, distance: 0 },
    { lng: -110.3128, lat: 24.1441, distance: 60 },
  ],
  actionDistance: 30,
  endDistance: 30,
  approachBearing: 0,
}

describe('terreno DEM para el motor 3D', () => {
  it('decodifica píxeles Terrarium a elevaciones en metros', () => {
    const elevations = decodeTerrariumRgba(
      new Uint8ClampedArray([
        ...terrariumPixel(10.5),
        ...terrariumPixel(1234.25),
        ...terrariumPixel(-250),
      ]),
      3,
      1,
    )
    expect(elevations[0]).toBeCloseTo(10.5, 2)
    expect(elevations[1]).toBeCloseTo(1234.25, 2)
    // Batimetría negativa extrema se sanea a nivel del mar.
    expect(elevations[2]).toBe(0)
  })

  it('interpola bilinealmente y respeta el orden norte-sur de la malla', () => {
    const terrain = buildTerrainGrid({
      bounds: { minLng: 0, maxLng: 10, minLat: 0, maxLat: 10 },
      cols: 2,
      rows: 2,
      sampler: (_u, v) => (v === 0 ? 100 : 20),
    })
    // Fila 0 = norte (lat 10) con 100 m; fila 1 = sur (lat 0) con 20 m.
    expect(sampleTerrainElevation(terrain, 5, 10)).toBeCloseTo(100, 5)
    expect(sampleTerrainElevation(terrain, 5, 0)).toBeCloseTo(20, 5)
    expect(sampleTerrainElevation(terrain, 5, 5)).toBeCloseTo(60, 5)
    // Fuera de la malla se mantiene el valor del borde.
    expect(sampleTerrainElevation(terrain, 25, 25)).toBeCloseTo(100, 5)
  })

  it('descarga y une teselas Terrarium mediante fetcher/decoder inyectables', async () => {
    const requested: string[] = []
    const data = await fetchManeuverTerrain(geometry, {
      zoom: 14,
      marginMeters: 100,
      tileTemplate: 'https://dem.test/{z}/{x}/{y}.png',
      fetcher: async (url) => {
        requested.push(url)
        return new ArrayBuffer(4)
      },
      decoder: async () => ({
        data: new Uint8ClampedArray(terrariumPixel(321.5)),
        width: 1,
        height: 1,
      }),
    })
    expect(requested.length).toBeGreaterThan(0)
    expect(requested[0]).toContain('https://dem.test/14/')
    expect(data.source).toBe('terrarium')
    expect(data.tilesLoaded).toBe(requested.length)
    expect(data.bounds.minLng).toBeLessThan(-110.31328)
    expect(data.bounds.maxLat).toBeGreaterThan(24.14374)
    expect(
      sampleTerrainElevation(data, -110.31328, 24.14374),
    ).toBeCloseTo(321.5, 1)
  })

  it('falla si ninguna tesela DEM se puede descargar', async () => {
    await expect(
      fetchManeuverTerrain(geometry, {
        fetcher: async () => {
          throw new Error('sin red')
        },
      }),
    ).rejects.toThrow('sin red')
  })

  it('crea un terreno plano de respaldo', () => {
    const flat = createFlatTerrain()
    expect(flat.source).toBe('flat')
    expect(sampleTerrainElevation(flat, 12, 34)).toBe(0)
  })
})
