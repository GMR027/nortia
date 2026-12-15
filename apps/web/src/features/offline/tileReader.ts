import { tileCacheKey, type OfflineCacheKind } from './cacheKeys'
import { readOfflineIndex, readyOfflineEntriesForUser } from './localIndex'

let activeUser: string | null = null

/** Mismo usuario activo que usa el protocolo `nortia://` de MapLibre. */
export function setOfflineTileReaderUser(userId: string | null): void {
  activeUser = userId
}

export type OfflineTileReaderDeps = {
  /** Permite inyectar un abridor de caché en pruebas. */
  cacheOpener?: (name: string) => Promise<Cache>
  /** Si no se indica, usa el usuario activo del protocolo offline. */
  user?: string | null
}

/**
 * Lee una tesela ya descargada de las regiones offline listas.
 * Sirve para que el motor 3D reuse la caché `nortia://` sin depender de MapLibre.
 */
export async function readOfflineTileBuffer(
  kind: OfflineCacheKind,
  z: number,
  x: number,
  y: number,
  deps: OfflineTileReaderDeps = {},
): Promise<ArrayBuffer | null> {
  const opener =
    deps.cacheOpener ??
    (typeof caches !== 'undefined'
      ? (name: string) => caches.open(name)
      : null)
  if (!opener) return null

  const user = deps.user === undefined ? activeUser : deps.user
  const entries = user
    ? readyOfflineEntriesForUser(user)
    : readOfflineIndex().filter((entry) => entry.status === 'ready')
  if (entries.length === 0) return null

  const key = tileCacheKey(kind, z, x, y)
  for (const entry of entries) {
    try {
      const cache = await opener(entry.cacheName)
      const response = await cache.match(key, { ignoreVary: true })
      if (response) return await response.arrayBuffer()
    } catch {
      // Una caché corrupta o borrada no debe impedir probar las siguientes.
    }
  }
  return null
}
