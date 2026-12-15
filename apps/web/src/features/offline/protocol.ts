import { addProtocol } from 'maplibre-gl'
import { nortiaUrlToCacheKey } from './cacheKeys'
import { readOfflineIndex, readyOfflineEntriesForUser } from './localIndex'
import { setOfflineTileReaderUser } from './tileReader'
import { sanitizeTerrariumDemTile } from '../map/terrainTiles'

type OfflineDebugStats = {
  cacheHits: number
  cacheMisses: number
  activeUser: string | null
  offlineStyle: boolean
}

const stats: OfflineDebugStats = {
  cacheHits: 0,
  cacheMisses: 0,
  activeUser: null,
  offlineStyle: false,
}

const cacheHandles = new Map<string, Promise<Cache>>()
let registered = false

function openCache(name: string): Promise<Cache> {
  let handle = cacheHandles.get(name)
  if (!handle) {
    handle = caches.open(name)
    cacheHandles.set(name, handle)
  }
  return handle
}

function publishDebug() {
  if (!import.meta.env.DEV || typeof window === 'undefined') return
  ;(window as unknown as { __nortiaOffline?: OfflineDebugStats }).__nortiaOffline =
    { ...stats }
}

export function forgetOfflineCache(name: string): void {
  cacheHandles.delete(name)
}

export function setOfflineProtocolUser(userId: string | null): void {
  stats.activeUser = userId
  setOfflineTileReaderUser(userId)
  publishDebug()
}

export function setOfflineDebugStyle(offline: boolean): void {
  stats.offlineStyle = offline
  publishDebug()
}

export function offlineDebugStats(): OfflineDebugStats {
  return { ...stats }
}

/**
 * Registra el protocolo `nortia://`. MapLibre lo usa cuando el estilo offline
 * pide teselas vectoriales, satélite, DEM o glifos. La lectura va a Cache API.
 */
export function registerOfflineProtocol(): void {
  if (registered || typeof caches === 'undefined') return
  registered = true

  addProtocol('nortia', async (params, abortController) => {
    if (abortController.signal.aborted) {
      throw new DOMException('Solicitud cancelada', 'AbortError')
    }

    const key = nortiaUrlToCacheKey(params.url)
    if (!key) {
      stats.cacheMisses += 1
      publishDebug()
      throw new Error(`URL offline no válida: ${params.url}`)
    }

    // Al arrancar sin sesión resuelta, las teselas son públicas: podemos usar
    // cualquier caché lista del dispositivo. Después se filtra por usuario.
    const entries = stats.activeUser
      ? readyOfflineEntriesForUser(stats.activeUser)
      : readOfflineIndex().filter((entry) => entry.status === 'ready')

    for (const entry of entries) {
      const cache = await openCache(entry.cacheName)
      const response = await cache.match(key, { ignoreVary: true })

      if (response) {
        stats.cacheHits += 1
        publishDebug()
        const buffer = await response.arrayBuffer()
        const data = key.includes('/dem/')
          ? await sanitizeTerrariumDemTile(buffer)
          : buffer
        return { data }
      }
    }

    stats.cacheMisses += 1
    publishDebug()
    throw new Error(`Tesela sin descargar: ${params.url}`)
  })

  publishDebug()
}
