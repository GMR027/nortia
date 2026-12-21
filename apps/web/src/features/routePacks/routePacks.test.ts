import { createHash } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Sha256, sha256Hex } from './sha256'
import {
  bboxArea,
  bboxContains,
  parseRoutePackCatalog,
  routePackFileName,
  type RoutePackCatalogEntry,
} from './types'
import {
  findInstalledRoutePackForPoints,
  readInstalledRoutePacks,
  upsertInstalledRoutePack,
} from './localIndex'
import { localValhallaRouter } from './localValhalla'

const sampleCatalog = {
  schema_version: 1,
  version: '2026-12-19',
  regions: [
    {
      id: 'mexico-city',
      slug: 'mexico-city',
      name_es: 'Ciudad de México',
      name_en: 'Mexico City',
      country: 'MX',
      version: '2026-12-19',
      bbox: {
        min_lat: 19.0487187,
        min_lng: -99.3649242,
        max_lat: 19.5927573,
        max_lng: -98.9403028,
      },
      size_bytes: 106927895,
      sha256:
        'f87b90beeb9352377a943d7eac7cbd48a2999beeec2e231c02b249ccf300cfed',
      file: 'mexico-city-2026-12-19.tar.zst',
      url: '/route-packs/mexico-city-2026-12-19.tar.zst',
      modes: ['walk', 'bike', 'car', 'truck', 'ebike'],
      web: {
        tiles_url: '/route-packs/web/mexico-city-2026-12-19.tiles.tar',
        tiles_size_bytes: 61747200,
        tiles_sha256:
          'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      },
    },
  ],
}

function mockStorage() {
  const data = new Map<string, string>()
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
    removeItem: (key: string) => data.delete(key),
    clear: () => data.clear(),
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('sha256 incremental', () => {
  it('coincide con los vectores conocidos', () => {
    expect(sha256Hex(new Uint8Array())).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    )
    expect(sha256Hex(new TextEncoder().encode('abc'))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    )
  })

  it('coincide con crypto al actualizar por bloques irregulares', () => {
    const data = new Uint8Array(200_000)
    for (let index = 0; index < data.length; index += 1) {
      data[index] = (index * 31 + 7) % 256
    }
    const expected = createHash('sha256').update(data).digest('hex')
    const hash = new Sha256()
    let offset = 0
    const sizes = [1, 7, 63, 64, 65, 511, 1024, 4096]
    let step = 0
    while (offset < data.length) {
      const size = sizes[step % sizes.length]
      step += 1
      hash.update(data.subarray(offset, Math.min(data.length, offset + size)))
      offset += size
    }
    expect(hash.digestHex()).toBe(expected)
  })
})

describe('catálogo y geometría de paquetes de rutas', () => {
  it('parsea el catálogo con la sección web', () => {
    const entries = parseRoutePackCatalog(sampleCatalog)
    expect(entries).toHaveLength(1)
    const entry = entries[0]
    expect(entry.id).toBe('mexico-city')
    expect(entry.bbox.minLat).toBe(19.0487187)
    expect(entry.web?.tilesUrl).toBe(
      '/route-packs/web/mexico-city-2026-12-19.tiles.tar',
    )
    expect(entry.web?.tilesSizeBytes).toBe(61747200)
    expect(entry.modes).toEqual(['walk', 'bike', 'car', 'truck', 'ebike'])
  })

  it('valida la cobertura y el área del bbox', () => {
    const entry = parseRoutePackCatalog(sampleCatalog)[0]
    expect(bboxContains(entry.bbox, { lat: 19.4326, lng: -99.1332 })).toBe(true)
    expect(bboxContains(entry.bbox, { lat: 20.6597, lng: -103.3496 })).toBe(
      false,
    )
    expect(bboxArea(entry.bbox)).toBeGreaterThan(0)
    expect(routePackFileName(entry)).toBe('mexico-city-2026-12-19.tiles.tar')
  })
})

describe('índice local de paquetes instalados', () => {
  it('registra un paquete y encuentra rutas cubiertas', () => {
    const storage = mockStorage()
    const listeners: string[] = []
    vi.stubGlobal('window', {
      localStorage: storage,
      dispatchEvent: (event: Event) => {
        listeners.push(event.type)
        return true
      },
    })
    vi.stubGlobal('CustomEvent', class {
      type: string
      constructor(type: string) {
        this.type = type
      }
    })

    const entry: RoutePackCatalogEntry = parseRoutePackCatalog(sampleCatalog)[0]
    const installed = {
      id: entry.id,
      slug: entry.slug,
      nameEs: entry.nameEs,
      nameEn: entry.nameEn,
      country: entry.country,
      version: entry.version,
      bbox: entry.bbox,
      web: entry.web!,
      installedAt: 1234,
    }
    upsertInstalledRoutePack(installed)

    expect(readInstalledRoutePacks()).toEqual([installed])
    expect(listeners).toContain('nortia:route-packs-changed')
    const found = findInstalledRoutePackForPoints([
      { lat: 19.4326, lng: -99.1332 },
      { lat: 19.4352, lng: -99.1412 },
    ])
    expect(found?.id).toBe('mexico-city')
    expect(
      findInstalledRoutePackForPoints([
        { lat: 19.4326, lng: -99.1332 },
        { lat: 20.6597, lng: -103.3496 },
      ]),
    ).toBeNull()
  })
})

describe('motor local de rutas', () => {
  it('en línea delega al servidor aunque haya paquete instalado', async () => {
    vi.stubGlobal('navigator', { onLine: true })

    await expect(
      localValhallaRouter(
        '/route',
        {
          locations: [
            { lat: 24.1425475, lon: -110.312904 },
            { lat: 24.1436012, lon: -110.3118794 },
          ],
        },
        {},
      ),
    ).resolves.toBeNull()
  })
})
