import type { PerformanceProfile } from '../performance/profile'

export type Immersive3DUnavailableReason = 'webgl' | 'performance'

export type Immersive3DAvailability = {
  available: boolean
  reason: Immersive3DUnavailableReason | null
}

let cachedWebGLSupport: boolean | null = null

/**
 * Comprueba una sola vez si el navegador puede crear un contexto WebGL.
 * En simple: sin WebGL no se puede dibujar el mapa 3D inmersivo.
 */
export function detectWebGLSupport(): boolean {
  if (cachedWebGLSupport !== null) return cachedWebGLSupport
  if (typeof document === 'undefined') return false

  try {
    const canvas = document.createElement('canvas')
    const context =
      canvas.getContext('webgl2') ?? canvas.getContext('webgl')
    cachedWebGLSupport = Boolean(context)
  } catch {
    cachedWebGLSupport = false
  }

  return cachedWebGLSupport
}

/**
 * El modo inmersivo solo se ofrece en equipos con WebGL y perfil alto.
 * Quien tenga un equipo modesto puede forzarlo con «Más detalle» en Rendimiento.
 */
export function immersive3DAvailability({
  profile,
  webgl,
}: {
  profile: PerformanceProfile
  webgl: boolean
}): Immersive3DAvailability {
  if (!webgl) return { available: false, reason: 'webgl' }
  if (profile !== 'high') return { available: false, reason: 'performance' }
  return { available: true, reason: null }
}

/** La preferencia guardada solo se aplica si el equipo puede con el modo. */
export function isImmersive3DActive(
  preferred: boolean,
  availability: Immersive3DAvailability,
): boolean {
  return preferred && availability.available
}
