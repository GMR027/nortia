import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { decodeManeuverTile } from './vectorTiles'

const tilePath = resolve(__dirname, '__fixtures__/la-paz-z14.pbf')
const tileBytes = readFileSync(tilePath)
const tileBuffer = tileBytes.buffer.slice(
  tileBytes.byteOffset,
  tileBytes.byteOffset + tileBytes.byteLength,
)

describe('lectura de teselas vectoriales para el motor 3D', () => {
  it('extrae vialidades, edificios y áreas de una tesela real de La Paz', () => {
    const data = decodeManeuverTile(tileBuffer, 3171, 7059, 14, {
      minLng: -110.321,
      maxLng: -110.305,
      minLat: 24.136,
      maxLat: 24.15,
    })

    expect(data.tilesLoaded).toBe(1)
    expect(data.roads.length).toBeGreaterThan(5)
    expect(data.areas.length).toBeGreaterThan(0)
    expect(data.roads.some((road) => road.roadClass === 'primary')).toBe(true)
    expect(
      data.roads.every(
        (road) =>
          road.points.length >= 2 &&
          road.points.every(
            ([lng, lat]) => Number.isFinite(lng) && Number.isFinite(lat),
          ),
      ),
    ).toBe(true)
    expect(
      data.buildings.every(
        (building) =>
          building.rings.length > 0 &&
          building.rings[0].length >= 4 &&
          building.height >= 0,
      ),
    ).toBe(true)
  })
})
