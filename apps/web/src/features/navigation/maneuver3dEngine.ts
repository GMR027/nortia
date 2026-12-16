import { readOfflineTileBuffer } from '../offline/tileReader'
import type { OfflineCacheKind } from '../offline/cacheKeys'
import type { ManeuverSceneGeometry } from './maneuverMap'
import {
  MANEUVER_3D_TIMEOUT_MS,
  MANEUVER_3D_ZOOMS,
  maneuver3DRenderOptions,
  parseTileCoordinates,
  resolve3DRenderRequest,
  type ProjectedRoutePoint,
  type TileCoordinates,
} from './maneuver3d/capturePlan'
import type { ManeuverVectorData, SceneStats, TerrainData } from './maneuver3d/types'

export type Maneuver3DCaptureRequest = {
  key: string
  geometry: ManeuverSceneGeometry
  online: boolean
  /** Tamaño lógico del recuadro; el motor lo limita internamente. */
  width: number
  height: number
}

export type Maneuver3DCapture = {
  key: string
  renderer: '3d'
  viewWidth: number
  viewHeight: number
  /** PNG en data URL listo para `<img>`. */
  imageUrl: string
  /** Ruta visible proyectada a la cámara 3D, en píxeles lógicos del cuadro. */
  routePath: ProjectedRoutePoint[]
  stats?: SceneStats & { renderMs: number }
}

const CAPTURE_CACHE_LIMIT = 4
const TILE_MEMORY_LIMIT = 48
const VECTOR_MARGIN_METERS = 170
const TERRAIN_MARGIN_METERS = 240
const VECTOR_PLACEHOLDER = 'nortia://vector/{z}/{x}/{y}'
const TERRAIN_PLACEHOLDER = 'nortia://dem/{z}/{x}/{y}'
const TERRAIN_ONLINE_TEMPLATE =
  'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'

const captureCache = new Map<string, Maneuver3DCapture>()
const tileMemory = new Map<string, ArrayBuffer>()

function peekCachedCapture(key: string): Maneuver3DCapture | null {
  const cached = captureCache.get(key)
  if (!cached) return null
  // Movemos al final para un LRU sencillo.
  captureCache.delete(key)
  captureCache.set(key, cached)
  return cached
}

function rememberCapture(capture: Maneuver3DCapture): void {
  captureCache.delete(capture.key)
  captureCache.set(capture.key, capture)
  while (captureCache.size > CAPTURE_CACHE_LIMIT) {
    const oldest = captureCache.keys().next().value
    if (!oldest) break
    captureCache.delete(oldest)
  }
}

function recallTile(key: string): ArrayBuffer | null {
  const buffer = tileMemory.get(key)
  if (!buffer) return null
  tileMemory.delete(key)
  tileMemory.set(key, buffer)
  return buffer
}

function rememberTile(key: string, buffer: ArrayBuffer): void {
  tileMemory.delete(key)
  tileMemory.set(key, buffer)
  while (tileMemory.size > TILE_MEMORY_LIMIT) {
    const oldest = tileMemory.keys().next().value
    if (!oldest) break
    tileMemory.delete(oldest)
  }
}

export function peekManeuver3DCapture(key: string): Maneuver3DCapture | null {
  return key ? peekCachedCapture(key) : null
}

/** Solo para pruebas: limpia las cachés en memoria del motor. */
export function clearManeuver3DCaptureCache(): void {
  captureCache.clear()
  tileMemory.clear()
}

function abortError(): Error {
  return typeof DOMException !== 'undefined'
    ? new DOMException('Captura 3D cancelada', 'AbortError')
    : new Error('Captura 3D cancelada')
}

/**
 * Descarga una tesela con prioridad para la caché offline de Nortia.
 * Si no está descargada y hay red, consulta la URL remota.
 */
async function loadTileBuffer(
  kind: OfflineCacheKind,
  coords: TileCoordinates,
  url: string,
  online: boolean,
  signal: AbortSignal,
): Promise<ArrayBuffer> {
  const memoryKey = `${kind}:${coords.z}/${coords.x}/${coords.y}`
  const remembered = recallTile(memoryKey)
  if (remembered) return remembered

  const offline = await readOfflineTileBuffer(
    kind,
    coords.z,
    coords.x,
    coords.y,
  ).catch(() => null)
  if (signal.aborted) throw abortError()
  if (offline) {
    rememberTile(memoryKey, offline)
    return offline
  }

  const canFetchRemote = online && /^https?:\/\//i.test(url)
  if (!canFetchRemote) {
    throw new Error(
      `Tesela ${kind} ${coords.z}/${coords.x}/${coords.y} sin caché offline`,
    )
  }

  const response = await fetch(url, { signal, credentials: 'omit' })
  if (!response.ok) {
    throw new Error(`No se pudo descargar la tesela ${url} (${response.status})`)
  }
  const buffer = await response.arrayBuffer()
  if (signal.aborted) throw abortError()
  rememberTile(memoryKey, buffer)
  return buffer
}

async function loadVectorsWithFallback(options: {
  geometry: ManeuverSceneGeometry
  online: boolean
  onlineTemplate: string | null
  signal: AbortSignal
}): Promise<ManeuverVectorData> {
  const { fetchManeuverVectors } = await import('./maneuver3d/vectorTiles')
  const template = options.onlineTemplate ?? VECTOR_PLACEHOLDER
  const fetcher = async (url: string, requestSignal?: AbortSignal) => {
    const coords = parseTileCoordinates(url)
    if (!coords) throw new Error(`URL de tesela vectorial no válida: ${url}`)
    return loadTileBuffer(
      'vector',
      coords,
      url,
      options.online,
      requestSignal ?? options.signal,
    )
  }

  let lastError: unknown = null
  for (const zoom of MANEUVER_3D_ZOOMS) {
    if (options.signal.aborted) throw abortError()
    try {
      const data = await fetchManeuverVectors(options.geometry, {
        zoom,
        marginMeters: VECTOR_MARGIN_METERS,
        tileTemplate: template,
        fetcher,
        signal: options.signal,
      })
      if ((data.tilesLoaded ?? 0) > 0) return data
    } catch (error) {
      lastError = error
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error('Sin teselas vectoriales para la maniobra')
}

async function loadTerrainWithFallback(options: {
  geometry: ManeuverSceneGeometry
  online: boolean
  signal: AbortSignal
}): Promise<TerrainData | null> {
  const { fetchManeuverTerrain } = await import('./maneuver3d/terrain')
  const template = options.online
    ? TERRAIN_ONLINE_TEMPLATE
    : TERRAIN_PLACEHOLDER
  const fetcher = async (url: string, requestSignal?: AbortSignal) => {
    const coords = parseTileCoordinates(url)
    if (!coords) throw new Error(`URL de DEM no válida: ${url}`)
    const remoteUrl = TERRAIN_ONLINE_TEMPLATE.replace(
      '{z}',
      String(coords.z),
    )
      .replace('{x}', String(coords.x))
      .replace('{y}', String(coords.y))
    return loadTileBuffer(
      'dem',
      coords,
      options.online ? remoteUrl : url,
      options.online,
      requestSignal ?? options.signal,
    )
  }

  for (const zoom of MANEUVER_3D_ZOOMS) {
    if (options.signal.aborted) return null
    try {
      const terrain = await fetchManeuverTerrain(options.geometry, {
        zoom,
        marginMeters: TERRAIN_MARGIN_METERS,
        tileTemplate: template,
        fetcher,
        signal: options.signal,
      })
      if (terrain.tilesLoaded && terrain.tilesLoaded > 0) return terrain
    } catch {
      // El relieve es opcional: si falla, se dibuja con terreno plano.
    }
  }
  return null
}

/**
 * Captura una escena 3D real para la vista de maniobra.
 * Carga Three.js y el motor bajo demanda; devuelve null si no hay red/caché
 * suficiente o si WebGL falla para que quien llama use el motor 2D actual.
 */
export async function captureManeuver3D(
  request: Maneuver3DCaptureRequest,
  signal?: AbortSignal,
): Promise<Maneuver3DCapture | null> {
  if (signal?.aborted) return null
  const cached = peekCachedCapture(request.key)
  if (cached) return cached

  const dpr =
    typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
  const renderRequest = resolve3DRenderRequest(
    request.width,
    request.height,
    dpr,
  )
  const controller = new AbortController()
  const onExternalAbort = () => controller.abort()
  signal?.addEventListener('abort', onExternalAbort, { once: true })
  const timeoutId = globalThis.setTimeout(
    () => controller.abort(),
    MANEUVER_3D_TIMEOUT_MS,
  )

  try {
    const [vectorModule, , rendererModule] = await Promise.all([
      import('./maneuver3d/vectorTiles'),
      import('./maneuver3d/terrain'),
      import('./maneuver3d/renderer'),
    ])
    if (controller.signal.aborted) return null

    let onlineTemplate: string | null = null
    if (request.online) {
      try {
        onlineTemplate = await vectorModule.resolveTileTemplate(
          controller.signal,
        )
      } catch {
        onlineTemplate = null
      }
    }
    if (controller.signal.aborted) return null

    const [vectorResult, terrainResult] = await Promise.allSettled([
      loadVectorsWithFallback({
        geometry: request.geometry,
        online: request.online,
        onlineTemplate,
        signal: controller.signal,
      }),
      loadTerrainWithFallback({
        geometry: request.geometry,
        online: request.online,
        signal: controller.signal,
      }),
    ])
    if (controller.signal.aborted) return null
    if (vectorResult.status === 'rejected') {
      console.warn(
        '[maneuver3d] Sin teselas vectoriales; se usará el motor 2D.',
        vectorResult.reason,
      )
      return null
    }
    const terrain =
      terrainResult.status === 'fulfilled' ? terrainResult.value : null

    const result = rendererModule.renderManeuver3D(
      request.geometry,
      vectorResult.value,
      {
        width: renderRequest.width,
        height: renderRequest.height,
        pixelRatio: renderRequest.pixelRatio,
        ...maneuver3DRenderOptions(request.geometry),
      },
      { terrain },
    )
    if (signal?.aborted) return null
    if (!result.dataUrl?.startsWith('data:image/png')) return null

    const capture: Maneuver3DCapture = {
      key: request.key,
      renderer: '3d',
      viewWidth: renderRequest.width,
      viewHeight: renderRequest.height,
      imageUrl: result.dataUrl,
      routePath: result.routePath.map((point) => ({
        distance: point.distance,
        x: point.u * renderRequest.width,
        y: point.v * renderRequest.height,
      })),
      stats: result.stats,
    }
    rememberCapture(capture)
    return capture
  } catch (error) {
    if (!signal?.aborted) {
      console.warn(
        '[maneuver3d] No se pudo generar la vista 3D; se usará el motor 2D.',
        error,
      )
    }
    return null
  } finally {
    globalThis.clearTimeout(timeoutId)
    signal?.removeEventListener('abort', onExternalAbort)
  }
}
