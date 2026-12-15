import { describe, expect, it } from 'vitest'
import { tileCacheKey } from './cacheKeys'
import { upsertOfflineEntry } from './localIndex'
import {
  readOfflineTileBuffer,
  setOfflineTileReaderUser,
} from './tileReader'

function fakeCache(entries: Map<string, Uint8Array>): Cache {
  return {
    async match(key: string) {
      const bytes = entries.get(key)
      if (!bytes) return undefined
      return {
        async arrayBuffer() {
          return bytes.slice().buffer
        },
      }
    },
  } as unknown as Cache
}

function readyEntry(userId: string, cacheName: string) {
  return {
    userId,
    regionId: `region-${userId}`,
    slug: `region-${userId}`,
    nameEs: 'Región de prueba',
    nameEn: 'Test region',
    ownerId: null,
    minLng: -110.36,
    minLat: 24.1,
    maxLng: -110.27,
    maxLat: 24.18,
    minZoom: 10,
    maxZoom: 14,
    version: '1',
    sizeBytes: 100,
    cacheName,
    status: 'ready' as const,
    progress: 100,
    downloadedBytes: 100,
    totalBytes: 100,
    lastError: null,
    updatedAt: '2026-12-15T00:00:00.000Z',
  }
}

describe('lectura de teselas desde la caché offline', () => {
  it('encuentra una tesela vectorial o DEM de una región lista', async () => {
    upsertOfflineEntry(readyEntry('reader-user', 'nortia-reader-test'))
    const key = tileCacheKey('vector', 14, 3171, 7059)
    const payload = new Uint8Array([9, 8, 7, 6])
    const cache = fakeCache(new Map([[key, payload]]))
    const buffer = await readOfflineTileBuffer('vector', 14, 3171, 7059, {
      cacheOpener: async () => cache,
      user: 'reader-user',
    })
    expect(buffer ? Array.from(new Uint8Array(buffer)) : null).toEqual([
      9, 8, 7, 6,
    ])
  })

  it('devuelve null si la tesela no está descargada o es de otro usuario', async () => {
    const cache = fakeCache(new Map())
    expect(
      await readOfflineTileBuffer('dem', 14, 3171, 7059, {
        cacheOpener: async () => cache,
        user: 'reader-user',
      }),
    ).toBeNull()
    expect(
      await readOfflineTileBuffer('vector', 14, 3171, 7059, {
        cacheOpener: async () => cache,
        user: 'otro-usuario',
      }),
    ).toBeNull()
  })

  it('usa el usuario activo del protocolo offline cuando no se indica otro', async () => {
    setOfflineTileReaderUser('reader-user')
    try {
      const key = tileCacheKey('dem', 14, 3171, 7059)
      const cache = fakeCache(new Map([[key, new Uint8Array([1, 2])]]))
      const buffer = await readOfflineTileBuffer('dem', 14, 3171, 7059, {
        cacheOpener: async () => cache,
      })
      expect(buffer ? Array.from(new Uint8Array(buffer)) : null).toEqual([1, 2])
    } finally {
      setOfflineTileReaderUser(null)
    }
  })
})
