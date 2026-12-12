export type VoiceStage = 'far' | 'approach' | 'now'

export type VoicePrefix = {
  key: 'voiceNow' | 'voiceInMeters' | 'voiceInKilometer' | 'voiceInKilometers'
  options?: Record<string, unknown>
}

/**
 * Etapas de aviso por maniobra:
 * 1 km (si hay distancia suficiente), 300 m y “ahora”.
 */
export function shouldAnnounceStage(
  distanceMeters: number,
  stage: VoiceStage,
): boolean {
  if (!Number.isFinite(distanceMeters) || distanceMeters < 0) return false

  if (stage === 'far') {
    return distanceMeters <= 1_000 && distanceMeters > 500
  }

  if (stage === 'approach') {
    return distanceMeters <= 300 && distanceMeters > 30
  }

  return distanceMeters <= 30
}

/**
 * Prefijo natural para la distancia actual. Redondea los metros a 50 para
 * que la voz no diga “En 347 metros”.
 */
export function voicePrefix(distanceMeters: number): VoicePrefix {
  if (distanceMeters <= 30) {
    return { key: 'voiceNow' }
  }

  if (distanceMeters < 1_000) {
    const rounded = Math.max(50, Math.round(distanceMeters / 50) * 50)
    return {
      key: 'voiceInMeters',
      options: { distance: rounded },
    }
  }

  const kilometers = Number((distanceMeters / 1_000).toFixed(1))
  if (kilometers <= 1) {
    return { key: 'voiceInKilometer' }
  }

  return {
    key: 'voiceInKilometers',
    options: { distance: kilometers },
  }
}
