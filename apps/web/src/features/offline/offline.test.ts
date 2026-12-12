import { describe, expect, it } from 'vitest'
import {
  glyphCacheKey,
  nortiaUrlToCacheKey,
  tileCacheKey,
} from './cacheKeys'
import {
  MB,
  PROFILE_QUOTA_MB,
  quotaBytesForProfile,
} from './constants'
import { formatBytes, formatPercent } from './format'
import { checkDownload, usedOfflineBytes } from './quota'
import { fontstacks, offlineStyleFor } from './styles'
import {
  boundsContainPoint,
  cacheNameForRegion,
  countTilesForBounds,
  estimateRegionBytes,
  latToTile,
  lonToTile,
  regionContainsPoint,
  tileCoordsForBounds,
  tileRangeForBounds,
} from './tiles'
import type { OfflineLocalEntry } from './types'

const laPaz = {
  min_lng: -110.45,
  min_lat: 24.05,
  max_lng: -110.2,
  max_lat: 24.25,
  min_zoom: 6,
  max_zoom: 14,
}

const laPazBounds = {
  minLng: laPaz.min_lng,
  minLat: laPaz.min_lat,
  maxLng: laPaz.max_lng,
  maxLat: laPaz.max_lat,
}

const baja = {
  min_lng: -115.1,
  min_lat: 22.75,
  max_lng: -109.35,
  max_lat: 28.1,
  min_zoom: 6,
  max_zoom: 12,
}

function entry(overrides: Partial<OfflineLocalEntry> = {}): OfflineLocalEntry {
  return {
    userId: 'user-a',
    regionId: 'region-a',
    slug: 'region-a',
    nameEs: 'Región A',
    nameEn: 'Region A',
    ownerId: null,
    minLng: -110.4,
    minLat: 24.1,
    maxLng: -110.2,
    maxLat: 24.2,
    minZoom: 6,
    maxZoom: 14,
    version: '1',
    sizeBytes: 10 * MB,
    cacheName: 'cache-a',
    status: 'ready',
    progress: 100,
    downloadedBytes: 8 * MB,
    totalBytes: 8 * MB,
    lastError: null,
    updatedAt: '2026-11-01T00:00:00.000Z',
    ...overrides,
  }
}

describe('teselas offline', () => {
  it('convierte coordenadas a teselas Web Mercator', () => {
    expect(lonToTile(-110.3128, 12)).toBe(792)
    expect(latToTile(24.1426, 12)).toBe(1764)
    expect(latToTile(90, 10)).toBe(0)
    expect(latToTile(-90, 10)).toBe(1023)
  })

  it('calcula el rango de teselas de un bbox', () => {
    const range = tileRangeForBounds(
      { minLng: -110.45, minLat: 24.05, maxLng: -110.2, maxLat: 24.25 },
      12,
    )

    expect(range.minX).toBeLessThanOrEqual(range.maxX)
    expect(range.minY).toBeLessThanOrEqual(range.maxY)
    expect(range.minX).toBe(791)
    expect(range.maxX).toBe(794)
  })

  it('cuenta y enumera las mismas teselas', () => {
    const coords = tileCoordsForBounds(laPazBounds, 10, 12)
    expect(coords).toHaveLength(countTilesForBounds(laPazBounds, 10, 12))
    expect(new Set(coords.map((tile) => `${tile.z}/${tile.x}/${tile.y}`)).size).toBe(
      coords.length,
    )
  })

  it('estima más tamaño para Baja Sur que para La Paz', () => {
    const laPazBytes = estimateRegionBytes(laPaz)
    const bajaBytes = estimateRegionBytes(baja)

    expect(laPazBytes).toBeGreaterThan(0)
    expect(bajaBytes).toBeGreaterThan(laPazBytes)
    expect(bajaBytes).toBeLessThan(500 * MB)
  })

  it('sabe si un punto está dentro de una región', () => {
    expect(boundsContainPoint(laPazBounds, -110.3128, 24.1426)).toBe(true)
    expect(boundsContainPoint(laPazBounds, -111, 24.1426)).toBe(false)
    expect(regionContainsPoint(laPaz, -110.3128, 24.1426, 12)).toBe(true)
    expect(regionContainsPoint(laPaz, -110.3128, 24.1426, 20)).toBe(false)
  })

  it('genera nombres de caché estables y seguros', () => {
    expect(cacheNameForRegion('user-1', 'region-1', '2026.11')).toBe(
      'nortia-offline-user-1-region-1-2026.11',
    )
    expect(cacheNameForRegion('user-1', 'region-1', 'a b/c')).toBe(
      'nortia-offline-user-1-region-1-a_b_c',
    )
  })
})

describe('cuota offline', () => {
  it('aplica 200, 500 y 1000 MB según el perfil', () => {
    expect(PROFILE_QUOTA_MB.low).toBe(200)
    expect(PROFILE_QUOTA_MB.medium).toBe(500)
    expect(PROFILE_QUOTA_MB.high).toBe(1000)
    expect(quotaBytesForProfile('low')).toBe(200 * MB)
    expect(quotaBytesForProfile('high')).toBe(1000 * MB)
  })

  it('bloquea una región que no cabe en la cuota', () => {
    const result = checkDownload(
      { size_bytes: 350 * MB },
      'low',
      0,
    )
    expect(result.allowed).toBe(false)
    if (!result.allowed) expect(result.reason).toBe('quotaExceeded')
  })

  it('bloquea regiones de más de 500 MB', () => {
    const result = checkDownload({ size_bytes: 600 * MB }, 'high', 0)
    expect(result.allowed).toBe(false)
    if (!result.allowed) expect(result.reason).toBe('regionTooLarge')
  })

  it('permite una región que cabe', () => {
    const result = checkDownload({ size_bytes: 8 * MB }, 'low', 10 * MB)
    expect(result.allowed).toBe(true)
  })

  it('suma solo descargas listas o en curso del usuario', () => {
    const entries = [
      entry({ downloadedBytes: 8 * MB }),
      entry({
        regionId: 'region-b',
        status: 'downloading',
        downloadedBytes: 2 * MB,
      }),
      entry({
        regionId: 'region-c',
        status: 'failed',
        downloadedBytes: 50 * MB,
      }),
      entry({ userId: 'user-b', regionId: 'region-d' }),
    ]

    expect(usedOfflineBytes(entries, 'user-a')).toBe(10 * MB)
    expect(usedOfflineBytes(entries, 'user-b')).toBe(8 * MB)
  })
})

describe('claves y estilos offline', () => {
  it('convierte las URL nortia:// a claves de caché', () => {
    expect(nortiaUrlToCacheKey('nortia://vector/12/792/1764')).toBe(
      'https://offline.nortia.local/vector/12/792/1764',
    )
    expect(tileCacheKey('satellite', 12, 792, 1764)).toBe(
      'https://offline.nortia.local/satellite/12/792/1764',
    )
    expect(glyphCacheKey('Noto Sans Regular', '0-255')).toBe(
      'https://offline.nortia.local/glyph/Noto Sans Regular/0-255.pbf',
    )
    expect(nortiaUrlToCacheKey('https://example.com/tile')).toBeNull()
  })

  it('genera estilos que leen del protocolo offline', () => {
    for (const name of ['mercedes', 'dark', 'satellite'] as const) {
      const style = offlineStyleFor(name)
      expect(style.glyphs).toBe('nortia://glyph/{fontstack}/{range}.pbf')
      expect(style.sources.openmaptiles).toMatchObject({
        type: 'vector',
        tiles: ['nortia://vector/{z}/{x}/{y}'],
      })
    }

    expect(offlineStyleFor('satellite').sources.satellite).toMatchObject({
      type: 'raster',
      tiles: ['nortia://satellite/{z}/{x}/{y}'],
    })
    expect(offlineStyleFor('mercedes').sources.terrain).toMatchObject({
      type: 'raster-dem',
      tiles: ['nortia://dem/{z}/{x}/{y}'],
    })
  })

  it('encuentra las familias Noto Sans de los estilos', () => {
    const stacks = fontstacks()
    expect(stacks).toContain('Noto Sans Regular')
    expect(stacks).toContain('Noto Sans Bold')
    expect(stacks).toContain('Noto Sans Italic')
  })
})

describe('formato offline', () => {
  it('muestra MB y GB', () => {
    expect(formatBytes(0)).toBe('0 MB')
    expect(formatBytes(8 * MB)).toBe('8.0 MB')
    expect(formatBytes(500 * MB)).toBe('500.0 MB')
    expect(formatBytes(1024 * MB)).toBe('1.0 GB')
  })

  it('limita los porcentajes', () => {
    expect(formatPercent(-4)).toBe('0 %')
    expect(formatPercent(42.6)).toBe('43 %')
    expect(formatPercent(180)).toBe('100 %')
  })
})
