import {
  PERFORMANCE_STORAGE_KEY,
  readPerformanceMode,
  type PerformanceMode,
} from '../performance/profile'

export type ProfileVisibility = 'private' | 'public'

export type UserPreferences = {
  performanceMode: PerformanceMode
  a11yTextLarge: boolean
  a11yHighContrast: boolean
  a11yReduceMotion: boolean
  locationConsent: boolean
  profileVisibility: ProfileVisibility
}

export type UserSettingsRow = {
  performance_mode?: string | null
  a11y_text_large?: boolean | null
  a11y_high_contrast?: boolean | null
  a11y_reduce_motion?: boolean | null
  location_consent?: boolean | null
}

export type ProfilePreferencesRow = {
  profile_visibility?: string | null
}

export const SETTINGS_PREFERENCES_STORAGE_KEY = 'nortia.settings.preferences'

export const DEFAULT_PREFERENCES: UserPreferences = {
  performanceMode: 'auto',
  a11yTextLarge: false,
  a11yHighContrast: false,
  a11yReduceMotion: false,
  locationConsent: true,
  profileVisibility: 'private',
}

const PERFORMANCE_MODES: PerformanceMode[] = ['auto', 'fast', 'detailed']

function isPerformanceMode(value: unknown): value is PerformanceMode {
  return PERFORMANCE_MODES.includes(value as PerformanceMode)
}

function isProfileVisibility(value: unknown): value is ProfileVisibility {
  return value === 'private' || value === 'public'
}

function readBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

/**
 * Mezcla lo guardado con los valores por defecto y descarta datos corruptos.
 * En simple: si una preferencia no es válida, usamos la de fábrica.
 */
export function normalizePreferences(
  value: unknown,
  fallback: UserPreferences = DEFAULT_PREFERENCES,
): UserPreferences {
  if (!value || typeof value !== 'object') return fallback

  const row = value as Record<string, unknown>

  return {
    performanceMode: isPerformanceMode(row.performanceMode)
      ? row.performanceMode
      : fallback.performanceMode,
    a11yTextLarge: readBoolean(row.a11yTextLarge, fallback.a11yTextLarge),
    a11yHighContrast: readBoolean(
      row.a11yHighContrast,
      fallback.a11yHighContrast,
    ),
    a11yReduceMotion: readBoolean(
      row.a11yReduceMotion,
      fallback.a11yReduceMotion,
    ),
    locationConsent: readBoolean(
      row.locationConsent,
      fallback.locationConsent,
    ),
    profileVisibility: isProfileVisibility(row.profileVisibility)
      ? row.profileVisibility
      : fallback.profileVisibility,
  }
}

/** Convierte las filas de Supabase en preferencias listas para la app. */
export function preferencesFromDatabase(
  settings: UserSettingsRow | null | undefined,
  profile: ProfilePreferencesRow | null | undefined,
  fallback: UserPreferences = DEFAULT_PREFERENCES,
): UserPreferences {
  return {
    performanceMode: isPerformanceMode(settings?.performance_mode)
      ? settings.performance_mode
      : fallback.performanceMode,
    a11yTextLarge: readBoolean(
      settings?.a11y_text_large,
      fallback.a11yTextLarge,
    ),
    a11yHighContrast: readBoolean(
      settings?.a11y_high_contrast,
      fallback.a11yHighContrast,
    ),
    a11yReduceMotion: readBoolean(
      settings?.a11y_reduce_motion,
      fallback.a11yReduceMotion,
    ),
    locationConsent: readBoolean(
      settings?.location_consent,
      fallback.locationConsent,
    ),
    profileVisibility: isProfileVisibility(profile?.profile_visibility)
      ? profile.profile_visibility
      : fallback.profileVisibility,
  }
}

/**
 * Lee la copia local para aplicar accesibilidad antes de que responda la red.
 * Los invitados y las sesiones sin conexión también conservan sus preferencias.
 */
export function readLocalPreferences(): UserPreferences {
  if (typeof window === 'undefined') return DEFAULT_PREFERENCES

  const fallback: UserPreferences = {
    ...DEFAULT_PREFERENCES,
    performanceMode: readPerformanceMode(),
  }

  try {
    const raw = window.localStorage.getItem(SETTINGS_PREFERENCES_STORAGE_KEY)
    const storedMode = readPerformanceMode()
    if (!raw) return { ...fallback, performanceMode: storedMode }

    return {
      ...normalizePreferences(JSON.parse(raw), fallback),
      // La clave antigua sigue siendo la fuente del modo de rendimiento para
      // invitados y para cualquier pantalla que la actualice directamente.
      performanceMode: storedMode,
    }
  } catch {
    return fallback
  }
}

/** Guarda una copia local; si el navegador la bloquea, la app sigue funcionando. */
export function persistPreferences(preferences: UserPreferences): void {
  if (typeof window === 'undefined') return

  try {
    window.localStorage.setItem(
      SETTINGS_PREFERENCES_STORAGE_KEY,
      JSON.stringify(preferences),
    )
    window.localStorage.setItem(
      PERFORMANCE_STORAGE_KEY,
      preferences.performanceMode,
    )
  } catch {
    // Sin almacenamiento local las preferencias duran lo que la pestaña.
  }
}

type PreferenceRoot = {
  dataset: DOMStringMap
}

/** Aplica los atributos que ya entiende tokens.css. */
export function applyPreferences(
  preferences: UserPreferences,
  root: PreferenceRoot | null = typeof document === 'undefined'
    ? null
    : document.documentElement,
): void {
  if (!root) return

  root.dataset.textSize = preferences.a11yTextLarge ? 'large' : 'normal'
  root.dataset.contrast = preferences.a11yHighContrast ? 'high' : 'normal'
  root.dataset.reduceMotion = preferences.a11yReduceMotion ? 'true' : 'false'
}
