import { Map as MapLibreMap, setWorkerUrl } from 'maplibre-gl'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import {
  buildProjectedManeuverScene,
  fitManeuverCamera,
  type ManeuverCapture,
  type ManeuverCaptureRequest,
} from './maneuverMap'
import { buildManeuverStyle } from './maneuverStyle'

setWorkerUrl(maplibreWorkerUrl)

const MAX_RENDER_SIDE = 1000
const PIXEL_RATIO = 2
const STYLE_TIMEOUT_MS = 8000
const TILE_TIMEOUT_MS = 7000
const MAX_CACHE_ENTRIES = 6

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
  private online: boolean | null = null
  private chain: Promise<unknown> = Promise.resolve()
  private cache = new Map<string, ManeuverCapture>()
  private destroyed = false

  private async ensureMap(
    online: boolean,
    width: number,
    height: number,
    signal: AbortSignal,
  ): Promise<MapLibreMap | null> {
    if (this.destroyed || signal.aborted) return null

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
      const style = buildManeuverStyle(online)
      this.online = online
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
      if (this.online !== online) {
        const style = buildManeuverStyle(online)
        this.online = online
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
  ): Promise<ManeuverCapture | null> {
    if (this.destroyed || signal.aborted) return null

    const scale = Math.min(
      1,
      MAX_RENDER_SIDE / Math.max(request.width, request.height),
    )
    const viewWidth = Math.max(180, Math.round(request.width * scale))
    const viewHeight = Math.max(140, Math.round(request.height * scale))

    const map = await this.ensureMap(
      request.online,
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

    await waitUntil(
      () => map.loaded() && map.areTilesLoaded(),
      signal,
      TILE_TIMEOUT_MS,
    )
    if (signal.aborted || !map.isStyleLoaded()) return null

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
      renderer: 'map',
      imageUrl,
      ...projected,
    }
  }

  peek(key: string): ManeuverCapture | null {
    return this.cache.get(key) ?? null
  }

  capture(
    request: ManeuverCaptureRequest,
    signal: AbortSignal,
  ): Promise<ManeuverCapture | null> {
    if (this.destroyed) return Promise.resolve(null)
    const cached = this.cache.get(request.key)
    if (cached) return Promise.resolve(cached)

    const run = () =>
      this.runCapture(request, signal).then((capture) => {
        if (capture) {
          this.cache.set(request.key, capture)
          if (this.cache.size > MAX_CACHE_ENTRIES) {
            const oldest = this.cache.keys().next().value
            if (oldest) this.cache.delete(oldest)
          }
        }
        return capture
      })

    const job = this.chain.then(run, run)
    this.chain = job.then(
      () => undefined,
      () => undefined,
    )
    return job
  }

  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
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
export function acquireManeuverMapEngine(): ManeuverMapEngine {
  if (sharedDisposeTimer !== null) {
    window.clearTimeout(sharedDisposeTimer)
    sharedDisposeTimer = null
  }
  sharedConsumers += 1
  if (!sharedEngine) sharedEngine = new ManeuverMapEngine()
  return sharedEngine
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
