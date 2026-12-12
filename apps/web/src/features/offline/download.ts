import { DEFAULT_TILEJSON_URL, GLYPH_RANGES } from './constants'
import { glyphCacheKey, tileCacheKey } from './cacheKeys'
import {
  demTemplate,
  fontstacks,
  glyphTemplate,
  satelliteTemplate,
} from './styles'
import {
  cacheNameForRegion,
  layerMaxZoom,
  tileCoordsForBounds,
  tileUrl,
} from './tiles'
import type { OfflineProgress, OfflineRegionRow } from './types'
import { forgetOfflineCache } from './protocol'

export type OfflineDownloadErrorCode =
  | 'aborted'
  | 'tilejson'
  | 'network'
  | 'quota'
  | 'storage'
  | 'unsupported'

export class OfflineDownloadError extends Error {
  code: OfflineDownloadErrorCode

  constructor(code: OfflineDownloadErrorCode, message?: string) {
    super(message ?? code)
    this.name = 'OfflineDownloadError'
    this.code = code
  }
}

type TileJson = {
  tiles?: string[]
}

type DownloadTask = {
  kind: 'vector' | 'satellite' | 'dem' | 'glyph'
  remoteUrl: string
  cacheKey: string
}

type DownloadOptions = {
  userId: string
  region: OfflineRegionRow
  signal: AbortSignal
  maxBytes: number
  onProgress?: (progress: OfflineProgress) => void
}

type DownloadResult = {
  cacheName: string
  bytes: number
  tiles: number
}

const CONCURRENCY = 6
const RETRIES = 2

function assertNotAborted(signal: AbortSignal) {
  if (signal.aborted) {
    throw new OfflineDownloadError('aborted')
  }
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      signal.removeEventListener('abort', onAbort)
      resolve()
    }, ms)

    const onAbort = () => {
      window.clearTimeout(timer)
      reject(new OfflineDownloadError('aborted'))
    }

    signal.addEventListener('abort', onAbort, { once: true })
  })
}

function contentType(kind: DownloadTask['kind']): string {
  if (kind === 'satellite') return 'image/jpeg'
  if (kind === 'dem') return 'image/png'
  return 'application/x-protobuf'
}

function buildTasks(region: OfflineRegionRow, vectorTemplate: string): DownloadTask[] {
  const tasks = new Map<string, DownloadTask>()
  const bounds = {
    minLng: region.min_lng,
    minLat: region.min_lat,
    maxLng: region.max_lng,
    maxLat: region.max_lat,
  }

  const addTiles = (
    kind: 'vector' | 'satellite' | 'dem',
    template: string,
    minZoom: number,
    maxZoom: number,
  ) => {
    for (const tile of tileCoordsForBounds(bounds, minZoom, maxZoom)) {
      const cacheKey = tileCacheKey(kind, tile.z, tile.x, tile.y)
      tasks.set(cacheKey, {
        kind,
        remoteUrl: tileUrl(template, tile.z, tile.x, tile.y),
        cacheKey,
      })
    }
  }

  addTiles(
    'vector',
    vectorTemplate,
    region.min_zoom,
    layerMaxZoom('vector', region.max_zoom),
  )
  addTiles(
    'satellite',
    satelliteTemplate(),
    region.min_zoom,
    layerMaxZoom('satellite', region.max_zoom),
  )
  addTiles(
    'dem',
    demTemplate(),
    region.min_zoom,
    layerMaxZoom('dem', region.max_zoom),
  )

  const glyphs = glyphTemplate()
  for (const stack of fontstacks()) {
    for (const range of GLYPH_RANGES) {
      const cacheKey = glyphCacheKey(stack, range)
      tasks.set(cacheKey, {
        kind: 'glyph',
        remoteUrl: glyphs
          .replaceAll('{fontstack}', stack)
          .replaceAll('{range}', range),
        cacheKey,
      })
    }
  }

  return [...tasks.values()]
}

async function fetchTile(
  task: DownloadTask,
  signal: AbortSignal,
): Promise<Response | null> {
  let lastError: unknown = null

  for (let attempt = 0; attempt <= RETRIES; attempt += 1) {
    assertNotAborted(signal)

    try {
      const response = await fetch(task.remoteUrl, {
        signal,
        credentials: 'omit',
      })

      if (response.status === 404 || response.status === 204) {
        return null
      }

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`)
      }

      return response
    } catch (error) {
      if (signal.aborted) throw new OfflineDownloadError('aborted')
      lastError = error
      if (attempt < RETRIES) {
        await sleep(350 * (attempt + 1), signal)
      }
    }
  }

  throw new OfflineDownloadError(
    'network',
    lastError instanceof Error ? lastError.message : 'network',
  )
}

async function readTileJson(
  region: OfflineRegionRow,
  signal: AbortSignal,
): Promise<string> {
  const url = region.source_url || DEFAULT_TILEJSON_URL

  try {
    const response = await fetch(url, { signal, credentials: 'omit' })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const tileJson = (await response.json()) as TileJson
    const template = tileJson.tiles?.[0]
    if (!template) throw new Error('TileJSON sin plantilla')
    return template
  } catch (error) {
    if (signal.aborted) throw new OfflineDownloadError('aborted')
    throw new OfflineDownloadError(
      'tilejson',
      error instanceof Error ? error.message : 'tilejson',
    )
  }
}

/**
 * Descarga una región completa en Cache API. Es una operación todo o nada:
 * si falla, borra la caché parcial para no dejar un mapa a medias.
 */
export async function downloadRegion({
  userId,
  region,
  signal,
  maxBytes,
  onProgress,
}: DownloadOptions): Promise<DownloadResult> {
  if (typeof caches === 'undefined') {
    throw new OfflineDownloadError('unsupported')
  }

  const cacheName = cacheNameForRegion(userId, region.id, region.version)
  forgetOfflineCache(cacheName)
  await caches.delete(cacheName)

  let cache: Cache
  try {
    cache = await caches.open(cacheName)
  } catch {
    throw new OfflineDownloadError('storage')
  }

  // Si un trabajador falla, cancelamos los demás antes de borrar la caché.
  // Así nadie sigue escribiendo mientras limpiamos.
  const workerController = new AbortController()
  const abortWorkers = () => workerController.abort()
  signal.addEventListener('abort', abortWorkers, { once: true })

  try {
    const vectorTemplate = await readTileJson(region, signal)
    const tasks = buildTasks(region, vectorTemplate)
    const total = tasks.length
    let completed = 0
    let bytes = 0
    let cursor = 0
    let lastReport = 0

    const report = (force = false) => {
      const now = Date.now()
      if (!force && now - lastReport < 220) return
      lastReport = now
      onProgress?.({ completed, total, bytes })
    }

    report(true)

    const worker = async () => {
      while (true) {
        assertNotAborted(workerController.signal)
        const index = cursor
        cursor += 1
        const task = tasks[index]
        if (!task) return

        const response = await fetchTile(task, workerController.signal)

        if (response) {
          const buffer = await response.arrayBuffer()
          bytes += buffer.byteLength

          if (bytes > maxBytes) {
            throw new OfflineDownloadError('quota')
          }

          try {
            await cache.put(
              task.cacheKey,
              new Response(buffer, {
                status: 200,
                headers: { 'Content-Type': contentType(task.kind) },
              }),
            )
          } catch {
            throw new OfflineDownloadError('storage')
          }
        }

        completed += 1
        report()
      }
    }

    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, total) }, () => worker()),
    )
    report(true)

    return { cacheName, bytes, tiles: total }
  } catch (error) {
    workerController.abort()
    forgetOfflineCache(cacheName)
    await caches.delete(cacheName).catch(() => undefined)
    throw error
  } finally {
    signal.removeEventListener('abort', abortWorkers)
  }
}
