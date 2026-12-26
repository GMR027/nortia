export type VoiceStage = 'far' | 'approach' | 'now'

export type VoicePrefix = {
  key: 'voiceNow' | 'voiceInMeters' | 'voiceInKilometer' | 'voiceInKilometers'
  options?: Record<string, unknown>
}

/** Orden de los avisos: después de uno no se da otro anterior. */
export const VOICE_STAGES: readonly VoiceStage[] = ['far', 'approach', 'now']

/** Por debajo de esta velocidad (m/s) se considera que está en espera. */
const MOVING_SPEED_MPS = 0.5
/** A pie no se avisa con un kilómetro de antelación. */
const FAR_MIN_SPEED_MPS = 3
/** Separación mínima entre el aviso lejano y el previo. */
const FAR_GAP_M = 200

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/**
 * Suaviza la velocidad del GPS. Parado en un semáforo conserva la última en
 * movimiento, para que los avisos no se retrasen al arrancar.
 */
export function smoothSpeed(
  previous: number | null,
  speed: number | null | undefined,
): number | null {
  if (typeof speed !== 'number' || !Number.isFinite(speed)) return previous
  if (speed < MOVING_SPEED_MPS) return previous
  return previous === null ? speed : previous * 0.6 + speed * 0.4
}

/**
 * Distancias de aviso según la velocidad en m/s: 60 s, 20 s y 4 s antes.
 * Sin una velocidad fiable se usan 1 km, 300 m y 30 m.
 */
export function voiceDistances(speed: number | null): {
  far: number | null
  approach: number
  now: number
} {
  if (speed === null) return { far: 1_000, approach: 300, now: 30 }
  return {
    far: speed < FAR_MIN_SPEED_MPS ? null : clamp(speed * 60, 1_000, 2_000),
    approach: clamp(speed * 20, 60, 600),
    now: clamp(speed * 4, 15, 120),
  }
}

/** Aviso que toca a esta distancia, o `null` si todavía no toca ninguno. */
export function voiceStageFor(
  distanceMeters: number,
  speed: number | null = null,
): VoiceStage | null {
  if (!Number.isFinite(distanceMeters) || distanceMeters < 0) return null

  const { far, approach, now } = voiceDistances(speed)
  if (distanceMeters <= now) return 'now'
  if (distanceMeters <= approach) return 'approach'
  if (
    far !== null &&
    distanceMeters <= far &&
    distanceMeters > approach + FAR_GAP_M
  ) {
    return 'far'
  }
  return null
}

/** Solo se avisa si la etapa es posterior a la última anunciada. */
export function isLaterStage(
  stage: VoiceStage,
  announced: VoiceStage | undefined,
): boolean {
  return (
    announced === undefined ||
    VOICE_STAGES.indexOf(stage) > VOICE_STAGES.indexOf(announced)
  )
}

/**
 * Prefijo natural para la distancia actual. Redondea los metros a 50 (a 10 si
 * está muy cerca) para que la voz no diga “En 347 metros”.
 */
export function voicePrefix(
  distanceMeters: number,
  stage: VoiceStage,
): VoicePrefix {
  if (stage === 'now') {
    return { key: 'voiceNow' }
  }

  if (distanceMeters < 975) {
    const step = distanceMeters < 100 ? 10 : 50
    return {
      key: 'voiceInMeters',
      options: {
        distance: Math.max(10, Math.round(distanceMeters / step) * step),
      },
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
