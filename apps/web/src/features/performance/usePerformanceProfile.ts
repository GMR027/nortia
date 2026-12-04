import { useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { supabase } from '../../lib/supabase'
import {
  measureFps,
  profileForHardware,
  profileForMode,
  readPerformanceMode,
  type PerformanceMode,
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
  const { user } = useAuth()
  const [mode, setMode] = useState<PerformanceMode>(() => readPerformanceMode())
  const [measured, setMeasured] = useState<PerformanceProfile | null>(null)

  useEffect(() => {
    if (!user) {
      setMode(readPerformanceMode())
      return
    }

    let active = true

    void supabase
      .from('user_settings')
      .select('performance_mode')
      .eq('user_id', user.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active || error || !data?.performance_mode) return
        const saved = data.performance_mode as PerformanceMode
        setMode(saved === 'fast' || saved === 'detailed' ? saved : 'auto')
      })

    return () => {
      active = false
    }
  }, [user])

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
