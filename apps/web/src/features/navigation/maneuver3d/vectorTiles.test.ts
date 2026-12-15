import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  decodeManeuverTile,
  latToTile,
  lonToTile,
  tileLat,
  tileLng,
} from './vectorTiles'

const tilePath = resolve(__dirname, '__fixtures__/la-paz-z14.pbf')
const tileBytes = readFileSync(tilePath)
const tileBuffer = tileBytes.buffer.slice(
  tileBytes.byteOffset,
  tileBytes.byteOffset + tileBytes.byteLength,
)

describe('lectura de teselas vectoriales para el motor 3D', () => {
  it('extrae vialidades, edificios, cobertura y agua de una tesela real de La Paz', () => {
    const data = decodeManeuverTile(tileBuffer, 3171, 7059, 14, {
      minLng: -110.321,
      maxLng: -110.305,
      minLat: 24.136,
      maxLat: 24.15,
    })

    expect(data.tilesLoaded).toBe(1)
    expect(data.roads.length).toBeGreaterThan(20)
    expect(data.areas.length).toBeGreaterThan(5)
    expect(data.roads.some((road) => road.roadClass === 'primary')).toBe(true)
    // Metadatos nuevos para puentes, rampas, sentidos y superficies.
    expect(data.roads.some((road) => road.ramp)).toBe(true)
    expect(data.roads.some((road) => road.oneway === 1)).toBe(true)
    // Puentes y niveles: la tesela completa tiene features fuera del recorte.
    const full = decodeManeuverTile(tileBuffer, 3171, 7059, 14, {
      minLng: -180,
      maxLng: 180,
      minLat: -85,
      maxLat: 85,
    })
    expect(full.roads.some((road) => road.brunnel === 'bridge')).toBe(true)
    expect(full.roads.some((road) => road.layer > 0)).toBe(true)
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
      data.roads
        .filter((road) => road.roadClass === 'path')
        .every((road) => road.subclass === 'path' || road.subclass === 'footway'),
    ).toBe(true)
    // Capas naturales que antes se ignoraban.
    const landcover = data.areas.filter((area) => area.kind === 'landcover')
    expect(landcover.length).toBeGreaterThan(0)
    expect(landcover.some((area) => area.detail === 'grass')).toBe(true)
    expect(landcover.some((area) => area.subclass === 'park')).toBe(true)
    expect(data.areas.some((area) => area.kind === 'landuse')).toBe(true)
    expect((full.waterways ?? []).length).toBeGreaterThan(0)
    expect(
      (full.waterways ?? []).some((way) => way.waterClass === 'stream'),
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

  it('convierte entre coordenadas de tesela y longitud/latitud', () => {
    expect(lonToTile(-110.31328, 14)).toBe(3171)
    expect(latToTile(24.14374, 14)).toBe(7059)
    expect(tileLng(3171, 14)).toBeLessThan(-110.31)
    expect(tileLat(7059, 14)).toBeGreaterThan(24.14)
  })
})
