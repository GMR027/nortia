import { useEffect, useState } from 'react'
import { useUserPreferences } from '../settings/UserPreferencesContext'
import {
  measureFps,
  profileForHardware,
  profileForMode,
  type PerformanceProfile,
} from './profile'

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

    void measureFps().then((fps) => {
      if (!active || fps === null) return
      setMeasured(fps < 28 ? 'low' : fps < 45 ? 'medium' : 'high')
    })

    return () => {
      active = false
    }
  }, [mode])

  return profileForMode(mode, measured ?? hardwareProfile())
}
