import {
  ACTIVE_TRAVEL_MODES,
  type ActiveTravelMode,
  type ValhallaTrip,
} from '@nortia/shared'
import type { PlannerStop } from '../routing/types'
import type { VehicleProfile } from '../vehicle/types'

export type NavigationSession = {
  trip: ValhallaTrip
  mode: ActiveTravelMode
  language: 'es' | 'en'
  stops: PlannerStop[]
  /** Medidas del vehículo para que el recálculo no pierda el camión. */
  vehicleProfile?: VehicleProfile
  /** Hora local del dispositivo que se reutiliza en los recálculos. */
  departAt?: string
  createdAt: number
}

const STORAGE_KEY = 'nortia.navigation.session'
export const NAVIGATION_SESSION_TTL_MS = 2 * 60 * 60 * 1000

export function isValidNavigationSession(
  value: unknown,
): value is NavigationSession {
  if (!value || typeof value !== 'object') return false
  const session = value as Partial<NavigationSession>

  return (
    typeof session.createdAt === 'number' &&
    typeof session.mode === 'string' &&
    ACTIVE_TRAVEL_MODES.includes(session.mode as ActiveTravelMode) &&
    (session.language === 'es' || session.language === 'en') &&
    (session.departAt === undefined ||
      (typeof session.departAt === 'string' &&
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(session.departAt))) &&
    (session.vehicleProfile === undefined ||
      (typeof session.vehicleProfile === 'object' &&
        session.vehicleProfile !== null)) &&
    Array.isArray(session.stops) &&
    Boolean(
      session.trip &&
        typeof session.trip === 'object' &&
        Array.isArray(session.trip.legs) &&
        session.trip.legs.length > 0 &&
        session.trip.summary &&
        typeof session.trip.summary.length === 'number' &&
        typeof session.trip.summary.time === 'number',
    )
  )
}

export function saveNavigationSession(session: NavigationSession): void {
  if (typeof window === 'undefined') return

  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session))
  } catch {
    // Si el navegador bloquea el almacenamiento, la ruta sigue en memoria.
  }
}

export function loadNavigationSession(): NavigationSession | null {
  if (typeof window === 'undefined') return null

  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null

    const parsed: unknown = JSON.parse(raw)
    if (!isValidNavigationSession(parsed)) {
      clearNavigationSession()
      return null
    }

    if (Date.now() - parsed.createdAt > NAVIGATION_SESSION_TTL_MS) {
      clearNavigationSession()
      return null
    }

    return parsed
  } catch {
    clearNavigationSession()
    return null
  }
}

export function clearNavigationSession(): void {
  if (typeof window === 'undefined') return

  try {
    window.sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // Nada que limpiar.
  }
}
