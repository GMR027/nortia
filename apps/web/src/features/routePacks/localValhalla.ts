import {
  ValhallaError,
  type ValhallaRequestOptions,
} from '@nortia/shared'
import { findInstalledRoutePackForPoints } from './localIndex'
import { routePackFileName, type InstalledRoutePack } from './types'

type WorkerRouteResponse = {
  type: 'routeResult'
  id: number
  response: unknown
}

type WorkerRouteError = {
  type: 'routeError'
  id: number
  code?: number
  status?: number
  message: string
}

type WorkerMessage =
  | { type: 'ready' }
  | { type: 'loadError'; message: string }
  | WorkerRouteResponse
  | WorkerRouteError

type PendingRoute = {
  resolve: (value: unknown) => void
  reject: (error: unknown) => void
  cleanup: () => void
}

let worker: Worker | null = null
let workerKey: string | null = null
let readyPromise: Promise<void> | null = null
let resolveReady: (() => void) | null = null
let rejectReady: ((error: unknown) => void) | null = null
const pendingRoutes = new Map<number, PendingRoute>()
let nextRequestId = 1

function resetReadyPromise() {
  readyPromise = new Promise<void>((resolve, reject) => {
    resolveReady = resolve
    rejectReady = reject
  })
}

function rejectAllPending(error: unknown) {
  for (const [id, pending] of pendingRoutes) {
    pending.cleanup()
    pending.reject(error)
    pendingRoutes.delete(id)
  }
}

export function closeLocalValhalla(): void {
  const current = worker
  worker = null
  workerKey = null
  readyPromise = null
  resolveReady = null
  rejectReady = null
  rejectAllPending(
    new ValhallaError('cancelled', 'La petición a Valhalla se canceló.'),
  )
  if (current) current.terminate()
}

function createLocalWorker(pack: InstalledRoutePack): Promise<void> {
  const key = `${pack.id}@${pack.version}`
  if (worker && workerKey === key && readyPromise) {
    return readyPromise
  }
  closeLocalValhalla()
  workerKey = key
  resetReadyPromise()
  const loadPromise = readyPromise as Promise<void>

  let localWorker: Worker
  try {
    localWorker = new Worker(
      new URL('./valhalla.worker.ts', import.meta.url),
      { type: 'module' },
    )
  } catch (error) {
    worker = null
    workerKey = null
    readyPromise = null
    return Promise.reject(error)
  }
  worker = localWorker

  localWorker.onmessage = (event: MessageEvent<WorkerMessage>) => {
    if (worker !== localWorker) return
    const message = event.data
    if (!message || typeof message !== 'object') return

    if (message.type === 'ready') {
      resolveReady?.()
      resolveReady = null
      rejectReady = null
      return
    }
    if (message.type === 'loadError') {
      const error = new Error(message.message)
      rejectReady?.(error)
      resolveReady = null
      rejectReady = null
      return
    }
    if (message.type === 'routeResult') {
      const pending = pendingRoutes.get(message.id)
      if (!pending) return
      pendingRoutes.delete(message.id)
      pending.cleanup()
      pending.resolve(message.response)
      return
    }
    if (message.type === 'routeError') {
      const pending = pendingRoutes.get(message.id)
      if (!pending) return
      pendingRoutes.delete(message.id)
      pending.cleanup()
      pending.reject(
        new LocalEngineError(message.message, message.code, message.status),
      )
    }
  }

  localWorker.onerror = (event) => {
    if (worker !== localWorker) return
    const error = new Error(event.message || 'El motor local falló.')
    rejectReady?.(error)
    resolveReady = null
    rejectReady = null
    rejectAllPending(error)
  }

  localWorker.onmessageerror = () => {
    if (worker !== localWorker) return
    const error = new Error('El motor local devolvió una respuesta inválida.')
    rejectReady?.(error)
    resolveReady = null
    rejectReady = null
    rejectAllPending(error)
  }

  localWorker.postMessage({
    type: 'load',
    fileName: routePackFileName(pack),
  })

  return loadPromise
}

class LocalEngineError extends Error {
  code?: number
  status?: number

  constructor(message: string, code?: number, status?: number) {
    super(message)
    this.name = 'LocalEngineError'
    this.code = code
    this.status = status
  }
}

async function routeWithWorker(
  pack: InstalledRoutePack,
  request: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<unknown> {
  if (signal?.aborted) {
    throw new ValhallaError(
      'cancelled',
      'La petición a Valhalla se canceló.',
    )
  }
  await createLocalWorker(pack)
  if (signal?.aborted) {
    throw new ValhallaError(
      'cancelled',
      'La petición a Valhalla se canceló.',
    )
  }
  const currentWorker = worker
  if (!currentWorker) {
    throw new Error('El motor local no está disponible.')
  }

  return new Promise<unknown>((resolve, reject) => {
    const id = nextRequestId
    nextRequestId += 1
    const onAbort = () => {
      const pending = pendingRoutes.get(id)
      if (!pending) return
      pendingRoutes.delete(id)
      pending.cleanup()
      reject(
        new ValhallaError(
          'cancelled',
          'La petición a Valhalla se canceló.',
        ),
      )
    }
    const cleanup = () => {
      signal?.removeEventListener('abort', onAbort)
    }
    pendingRoutes.set(id, { resolve, reject, cleanup })
    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true })
    }
    currentWorker.postMessage({ type: 'route', id, request })
  })
}

function isNoRouteError(error: LocalEngineError): boolean {
  const lower = `${error.message}`.toLowerCase()
  return (
    error.code === 171 ||
    error.code === 442 ||
    lower.includes('unconnected') ||
    lower.includes('no path') ||
    lower.includes('no route') ||
    lower.includes('no suitable edges') ||
    lower.includes('unreachable') ||
    lower.includes('could not find')
  )
}

export async function localValhallaRouter(
  path: string,
  body: Record<string, unknown>,
  options: ValhallaRequestOptions,
): Promise<unknown | null> {
  if (path !== '/route') return null
  // En línea se usa siempre el servidor para no quedar atados a un paquete
  // descargado que pueda estar desactualizado; el paquete local es para offline.
  if (typeof navigator !== 'undefined' && navigator.onLine !== false) return null
  if (
    typeof window === 'undefined' ||
    typeof Worker === 'undefined' ||
    !navigator.storage?.getDirectory
  ) {
    return null
  }

  const rawLocations = body.locations
  if (!Array.isArray(rawLocations) || rawLocations.length < 2) return null
  const points = rawLocations.map((item) => {
    const location = item as { lat?: unknown; lon?: unknown }
    return {
      lat: Number(location?.lat),
      lng: Number(location?.lon),
    }
  })
  if (points.some((point) => !Number.isFinite(point.lat) || !Number.isFinite(point.lng))) {
    return null
  }

  const pack = findInstalledRoutePackForPoints(points)
  if (!pack) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new ValhallaError(
        'offlineMissingPack',
        'Sin conexión. Esta zona no está descargada.',
      )
    }
    return null
  }

  try {
    return await routeWithWorker(pack, body, options.signal)
  } catch (error) {
    if (error instanceof ValhallaError) throw error
    if (options.signal?.aborted) {
      throw new ValhallaError(
        'cancelled',
        'La petición a Valhalla se canceló.',
        { cause: error },
      )
    }
    if (error instanceof LocalEngineError) {
      if (isNoRouteError(error)) {
        throw new ValhallaError('noRoute', 'No hay ruta en la zona.', {
          status: error.status,
          details: error.message,
          cause: error,
        })
      }
      if (error.status !== undefined && error.status > 0 && error.status < 500) {
        throw new ValhallaError('badRequest', 'El motor local rechazó la ruta.', {
          status: error.status,
          details: error.message,
          cause: error,
        })
      }
    }
    closeLocalValhalla()
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new ValhallaError(
        'unavailable',
        'No pudimos calcular la ruta sin conexión.',
        { cause: error },
      )
    }
    return null
  }
}
