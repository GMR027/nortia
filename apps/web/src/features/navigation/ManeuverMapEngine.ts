import { Map as MapLibreMap, setWorkerUrl } from 'maplibre-gl'
import { MAPLIBRE_WORKER_URL } from '../map/maplibreWorker'
import {
  buildProjectedManeuverScene,
  captureFitsFrame,
  fitManeuverCamera,
  maneuverCaptureKey,
  maneuverContentKey,
  type ManeuverCapture,
  type ManeuverCaptureRequest,
} from './maneuverMap'
import { buildManeuverStyle } from './maneuverStyle'

setWorkerUrl(MAPLIBRE_WORKER_URL)

const MAX_RENDER_SIDE = 1000
const PIXEL_RATIO = 2
const STYLE_TIMEOUT_MS = 8000
const TILE_TIMEOUT_MS = 7000
const MAX_CACHE_ENTRIES = 8

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    window.requestAnimationFrame(() => resolve())
  })
}

async function waitUntil(
  predicate: () => boolean,
  signal: AbortSignal,
  timeoutMs: number,
): Promise<boolean> {
  const started = Date.now()
  while (!signal.aborted) {
    if (predicate()) return true
    if (Date.now() - started >= timeoutMs) return false
    await wait(60)
  }
  return false
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), 'image/png')
    } catch {
      resolve(null)
    }
  })
}

export class ManeuverMapEngine {
  private host: HTMLDivElement | null = null
  private map: MapLibreMap | null = null
  private styleKey = ''
  private chain: Promise<unknown> = Promise.resolve()
  private cache = new Map<string, ManeuverCapture>()
  private prefetchJob: {
    request: ManeuverCaptureRequest
    controller: AbortController
    promise: Promise<ManeuverCapture | null>
    /** La vista visible la está esperando: ya no se puede cancelar. */
    adopted: boolean
  } | null = null
  private destroyed = false

  private async ensureMap(
    { online, night }: Pick<ManeuverCaptureRequest, 'online' | 'night'>,
    width: number,
    height: number,
    signal: AbortSignal,
  ): Promise<MapLibreMap | null> {
    if (this.destroyed || signal.aborted) return null
    const styleKey = `${online ? 'online' : 'offline'}:${night ? 'night' : 'day'}`

    if (!this.host) {
      const host = document.createElement('div')
      host.setAttribute('aria-hidden', 'true')
      host.style.position = 'fixed'
      host.style.left = '-12000px'
      host.style.top = '0'
      host.style.opacity = '0'
      host.style.pointerEvents = 'none'
      host.style.zIndex = '-1'
      host.style.overflow = 'hidden'
      document.body.appendChild(host)
      this.host = host
    }

    this.host.style.width = `${width}px`
    this.host.style.height = `${height}px`

    if (!this.map) {
      const style = buildManeuverStyle(online, night)
      this.styleKey = styleKey
      const map = new MapLibreMap({
        container: this.host,
        style,
        center: [-110.3128, 24.1426],
        zoom: 15,
        pitch: 0,
        bearing: 0,
        interactive: false,
        attributionControl: false,
        canvasContextAttributes: { preserveDrawingBuffer: true },
        pixelRatio: PIXEL_RATIO,
        fadeDuration: 0,
        maxPitch: 0,
        dragRotate: false,
        pitchWithRotate: false,
        touchZoomRotate: false,
        doubleClickZoom: false,
        scrollZoom: false,
        boxZoom: false,
        keyboard: false,
      })
      this.map = map
    } else {
      this.map.resize()
      if (this.styleKey !== styleKey) {
        const style = buildManeuverStyle(online, night)
        this.styleKey = styleKey
        this.map.setStyle(style, { diff: false })
      }
    }

    const map = this.map
    if (!map) return null

    const styleReady = await waitUntil(
      () => Boolean(map.isStyleLoaded()),
      signal,
      STYLE_TIMEOUT_MS,
    )
    if (!styleReady || signal.aborted) return null
    return map
  }

  private async runCapture(
    request: ManeuverCaptureRequest,
    signal: AbortSignal,
    requireComplete: boolean,
  ): Promise<ManeuverCapture | null> {
    if (this.destroyed || signal.aborted) return null

    const scale = Math.min(
      1,
      MAX_RENDER_SIDE / Math.max(request.width, request.height),
    )
    const viewWidth = Math.max(180, Math.round(request.width * scale))
    const viewHeight = Math.max(140, Math.round(request.height * scale))

    const map = await this.ensureMap(
      request,
      viewWidth,
      viewHeight,
      signal,
    )
    if (!map || signal.aborted) return null

    const camera = fitManeuverCamera(
      request.geometry,
      viewWidth,
      viewHeight,
    )

    try {
      map.jumpTo({
        center: camera.center,
        zoom: camera.zoom,
        bearing: camera.bearing,
        pitch: 0,
      })
    } catch {
      return null
    }

    const tilesReady = await waitUntil(
      () => map.loaded() && map.areTilesLoaded(),
      signal,
      TILE_TIMEOUT_MS,
    )
    if (signal.aborted || !map.isStyleLoaded()) return null
    // Una precarga a medias no se guarda: la vista visible la volverá a pedir.
    if (requireComplete && !tilesReady) return null

    // Aseguramos que el último frame con la cámara nueva esté pintado.
    map.triggerRepaint()
    await nextFrame()
    if (signal.aborted) return null
    await nextFrame()
    if (signal.aborted) return null

    const canvas = map.getCanvas()
    const blob = await canvasToBlob(canvas)
    if (!blob || signal.aborted) return null

    const projected = buildProjectedManeuverScene(
      request.geometry,
      (lng, lat) => {
        const point = map.project([lng, lat])
        return { x: point.x, y: point.y }
      },
      viewWidth,
      viewHeight,
    )

    const imageUrl = URL.createObjectURL(blob)
    return {
      key: request.key,
      contentKey: maneuverContentKey(request),
      frame: { width: request.width, height: request.height },
      renderer: 'map',
      imageUrl,
      ...projected,
    }
  }

  /** Captura lista para este contenido y un recuadro igual o parecido. */
  find(request: Omit<ManeuverCaptureRequest, 'key'>): ManeuverCapture | null {
    const contentKey = maneuverContentKey(request)
    const cached =
      this.cache.get(maneuverCaptureKey(request)) ??
      [...this.cache.values()].find(
        (capture) =>
          capture.contentKey === contentKey &&
          captureFitsFrame(capture.frame, request),
      )
    if (!cached) return null
    // Se reinserta para que lo último usado sea lo último en salir.
    this.cache.delete(cached.key)
    this.cache.set(cached.key, cached)
    return cached
  }

  private store(capture: ManeuverCapture): void {
    this.cache.set(capture.key, capture)
    while (this.cache.size > MAX_CACHE_ENTRIES) {
      const oldest = this.cache.entries().next().value
      if (!oldest) return
      this.cache.delete(oldest[0])
      URL.revokeObjectURL(oldest[1].imageUrl)
    }
  }

  private enqueue(
    request: ManeuverCaptureRequest,
    signal: AbortSignal,
    requireComplete = false,
  ): Promise<ManeuverCapture | null> {
    const run = async () => {
      const cached = this.find(request)
      if (cached) return cached
      const capture = await this.runCapture(request, signal, requireComplete)
      if (capture) this.store(capture)
      return capture
    }
    const job = this.chain.then(run, run)
    this.chain = job.then(
      () => undefined,
      () => undefined,
    )
    return job
  }

  /** Captura para la vista visible: se adelanta a cualquier precarga. */
  async capture(
    request: ManeuverCaptureRequest,
    signal: AbortSignal,
  ): Promise<ManeuverCapture | null> {
    if (this.destroyed) return null
    const cached = this.find(request)
    if (cached) return cached

    const pending = this.prefetchJob
    if (pending && this.covers(pending.request, request)) {
      pending.adopted = true
      const capture = await pending.promise.catch(() => null)
      if (capture || signal.aborted) return capture
    } else {
      this.cancelPrefetch()
    }
    return this.enqueue(request, signal)
  }

  private covers(
    pending: ManeuverCaptureRequest,
    request: ManeuverCaptureRequest,
  ): boolean {
    return (
      maneuverContentKey(pending) === maneuverContentKey(request) &&
      captureFitsFrame(pending, request)
    )
  }

  /** Prepara una captura antes de que haga falta. Solo hay una en curso. */
  prefetch(request: ManeuverCaptureRequest): void {
    if (this.destroyed || this.find(request)) return
    if (this.prefetchJob && this.covers(this.prefetchJob.request, request)) return
    this.cancelPrefetch()

    const controller = new AbortController()
    const promise = this.enqueue(request, controller.signal, true)
    const job = { request, controller, promise, adopted: false }
    this.prefetchJob = job
    const clear = () => {
      if (this.prefetchJob === job) this.prefetchJob = null
    }
    promise.then(clear, clear)
  }

  cancelPrefetch(): void {
    if (!this.prefetchJob?.adopted) this.prefetchJob?.controller.abort()
    this.prefetchJob = null
  }

  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    this.prefetchJob?.controller.abort()
    this.prefetchJob = null
    for (const capture of this.cache.values()) {
      URL.revokeObjectURL(capture.imageUrl)
    }
    this.cache.clear()
    try {
      this.map?.remove()
    } catch {
      // El mapa pudo haberse destruido durante una carga.
    }
    this.map = null
    this.host?.remove()
    this.host = null
  }
}

let sharedEngine: ManeuverMapEngine | null = null
let sharedConsumers = 0
let sharedDisposeTimer: number | null = null

/** Una sola captura oculta se comparte entre navegación y vista previa. */
export function getManeuverMapEngine(): ManeuverMapEngine {
  if (!sharedEngine) sharedEngine = new ManeuverMapEngine()
  return sharedEngine
}

/** Mantiene vivo el motor mientras un componente lo usa (desde un efecto). */
export function acquireManeuverMapEngine(): void {
  if (sharedDisposeTimer !== null) {
    window.clearTimeout(sharedDisposeTimer)
    sharedDisposeTimer = null
  }
  sharedConsumers += 1
}

/** Libera el motor compartido; se destruye si nadie lo usa en 30 s. */
export function releaseManeuverMapEngine(): void {
  sharedConsumers = Math.max(0, sharedConsumers - 1)
  if (sharedConsumers > 0) return
  if (sharedDisposeTimer !== null) window.clearTimeout(sharedDisposeTimer)
  sharedDisposeTimer = window.setTimeout(() => {
    sharedDisposeTimer = null
    if (sharedConsumers > 0) return
    sharedEngine?.destroy()
    sharedEngine = null
  }, 30_000)
}
