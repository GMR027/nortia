import { useEffect, useState } from 'react'
import { useUserPreferences } from '../settings/UserPreferencesContext'
import {
  measureFps,
  profileForFps,
  profileForHardware,
  profileForMode,
  type PerformanceProfile,
} from './profile'

/** Deja pasar el arranque de la pantalla antes de medir FPS. */
const FPS_WARMUP_MS = 900
const FPS_SAMPLE_MS = 360
const FPS_SAMPLE_COUNT = 3

let sharedFpsProfile: Promise<PerformanceProfile | null> | null = null

/**
 * Medición compartida por toda la app: se hace una sola vez, tras un breve
 * calentamiento y con varias muestras cortas; nos quedamos con la mejor.
 * Así el arranque de una vista pesada (mapa, captura 3D) no hace que cada
 * componente nuevo baje el perfil por su cuenta.
 */
function measuredFpsProfile(): Promise<PerformanceProfile | null> {
  if (sharedFpsProfile) return sharedFpsProfile
  sharedFpsProfile = new Promise((resolve) => {
    const run = async (): Promise<PerformanceProfile | null> => {
      const samples: number[] = []
      for (let index = 0; index < FPS_SAMPLE_COUNT; index += 1) {
        const fps = await measureFps(FPS_SAMPLE_MS)
        if (fps !== null) samples.push(fps)
      }
      if (samples.length === 0) return null
      return profileForFps(Math.max(...samples))
    }
    globalThis.setTimeout(() => {
      void run().then(resolve)
    }, FPS_WARMUP_MS)
  })
  return sharedFpsProfile
}

function hardwareProfile(): PerformanceProfile {
  if (typeof navigator === 'undefined') return 'medium'

  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
  return profileForHardware(navigator.hardwareConcurrency, memory)
}

/**
 * Devuelve high, medium o low. Primero respeta la elección de la persona;
 * si está en automático, mira la memoria, los núcleos y una prueba corta de FPS.
 */
export function usePerformanceProfile(): PerformanceProfile {
  const { preferences } = useUserPreferences()
  const mode = preferences.performanceMode
  const [measured, setMeasured] = useState<PerformanceProfile | null>(null)

  useEffect(() => {
    if (mode !== 'auto') {
      setMeasured(null)
      return
    }

    const initial = hardwareProfile()
    if (initial === 'low') return

    let active = true
    void measuredFpsProfile().then((profile) => {
      if (active && profile) setMeasured(profile)
    })

    return () => {
      active = false
    }
  }, [mode])

  return profileForMode(mode, measured ?? hardwareProfile())
}
