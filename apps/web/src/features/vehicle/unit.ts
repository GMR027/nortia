import {
  ACTIVE_TRAVEL_MODES,
  type ActiveTravelMode,
} from '@nortia/shared'

export const TRAVEL_MODE_STORAGE_KEY = 'nortia.travelMode'

export function parseTravelMode(value: unknown): ActiveTravelMode | null {
  return typeof value === 'string' &&
    (ACTIVE_TRAVEL_MODES as readonly string[]).includes(value)
    ? (value as ActiveTravelMode)
    : null
}

export function readTravelMode(fallback: ActiveTravelMode): ActiveTravelMode {
  if (typeof window === 'undefined') return fallback

  try {
    return (
      parseTravelMode(window.localStorage.getItem(TRAVEL_MODE_STORAGE_KEY)) ??
      fallback
    )
  } catch {
    return fallback
  }
}

export function writeTravelMode(mode: ActiveTravelMode): void {
  if (typeof window === 'undefined') return

  try {
    window.localStorage.setItem(TRAVEL_MODE_STORAGE_KEY, mode)
  } catch {
    // Si el navegador bloquea el almacenamiento, la selección dura la sesión.
  }
}
