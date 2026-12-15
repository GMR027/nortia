import { useMemo } from 'react'
import { usePerformanceProfile } from '../performance/usePerformanceProfile'
import {
  detectWebGLSupport,
  immersive3DAvailability,
  isImmersive3DActive,
} from './immersive3d'
import { useMapPreferences } from './MapPreferencesContext'

/**
 * Resuelve si el mapa 3D inmersivo está disponible en este equipo y si la
 * persona lo tiene activado. Si el equipo no puede, nunca se aplica.
 */
export function useImmersive3D() {
  const profile = usePerformanceProfile()
  const { immersive3D } = useMapPreferences()
  const webgl = useMemo(() => detectWebGLSupport(), [])
  const availability = useMemo(
    () => immersive3DAvailability({ profile, webgl }),
    [profile, webgl],
  )

  return {
    ...availability,
    profile,
    preferred: immersive3D,
    enabled: isImmersive3DActive(immersive3D, availability),
  }
}
