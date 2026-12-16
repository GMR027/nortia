export const PERFORMANCE_STORAGE_KEY = 'nortia.performance.mode'

export type PerformanceProfile = 'high' | 'medium' | 'low'
export type PerformanceMode = 'auto' | 'fast' | 'detailed'

const MODES: PerformanceMode[] = ['auto', 'fast', 'detailed']

/**
 * Decide el perfil con la memoria y los núcleos del dispositivo.
 * En simple: menos memoria o menos núcleos significa menos detalle.
 */
export function profileForHardware(
  cores: number | undefined,
  memory: number | undefined,
): PerformanceProfile {
  const safeCores = cores ?? 4
  const safeMemory = memory ?? 4

  if (safeCores <= 2 || safeMemory <= 2) return 'low'
  if (safeCores <= 4 || safeMemory <= 4) return 'medium'
  return 'high'
}

/** Aplica la elección de la persona sobre el perfil automático. */
export function profileForMode(
  mode: PerformanceMode,
  automatic: PerformanceProfile,
): PerformanceProfile {
  if (mode === 'fast') return 'low'
  if (mode === 'detailed') return 'high'
  return automatic
}

/** Traduce una medición de FPS a perfil automático. */
export function profileForFps(fps: number): PerformanceProfile {
  if (fps < 28) return 'low'
  if (fps < 45) return 'medium'
  return 'high'
}

export function readPerformanceMode(): PerformanceMode {
  if (typeof window === 'undefined') return 'auto'

  try {
    const value = window.localStorage.getItem(PERFORMANCE_STORAGE_KEY)
    return MODES.includes(value as PerformanceMode)
      ? (value as PerformanceMode)
      : 'auto'
  } catch {
    return 'auto'
  }
}

/**
 * Mide los cuadros por segundo durante un momento. Si el navegador no
 * responde, devolvemos null y usamos solo la memoria y los núcleos.
 */
export function measureFps(durationMs = 650): Promise<number | null> {
  if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
    return Promise.resolve(null)
  }

  return new Promise((resolve) => {
    let frames = 0
    let finished = false
    const start = performance.now()

    const finish = (value: number | null) => {
      if (finished) return
      finished = true
      resolve(value)
    }

    const timeout = window.setTimeout(() => finish(null), durationMs + 400)

    const frame = (now: number) => {
      frames += 1
      const elapsed = now - start

      if (elapsed >= durationMs) {
        window.clearTimeout(timeout)
        finish(elapsed > 0 ? (frames / elapsed) * 1000 : null)
        return
      }

      window.requestAnimationFrame(frame)
    }

    window.requestAnimationFrame(frame)
  })
}
