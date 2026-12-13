export const SUPPORTED_LOCALES = ['es', 'en'] as const
export type Locale = (typeof SUPPORTED_LOCALES)[number]

export const DEFAULT_LOCALE: Locale = 'es'
export const LOCALE_STORAGE_KEY = 'nortia.locale'

export const NAMESPACES = [
  'common',
  'auth',
  'map',
  'places',
  'routing',
  'navigation',
  'settings',
  'notifications',
  'announcements',
  'legal',
  'errors',
  'tracks',
  'sync',
  'support',
  'admin',
] as const
export type Namespace = (typeof NAMESPACES)[number]

function parseLocale(value: string | null | undefined): Locale | null {
  if (!value) return null
  const lower = value.toLowerCase()
  if (lower === 'es' || lower.startsWith('es-')) return 'es'
  if (lower === 'en' || lower.startsWith('en-')) return 'en'
  return null
}

/**
 * Convierte cualquier idioma del navegador a uno de los dos que hablamos.
 * Si no es inglés, usamos español por defecto.
 */
export function normalizeLocale(value: string | null | undefined): Locale {
  return parseLocale(value) ?? DEFAULT_LOCALE
}

/** Idioma sugerido por el navegador; nunca lanza errores. */
export function detectBrowserLocale(): Locale {
  if (typeof navigator === 'undefined') return DEFAULT_LOCALE

  const candidates = [navigator.language, ...(navigator.languages ?? [])]
  for (const candidate of candidates) {
    const locale = parseLocale(candidate)
    if (locale) return locale
  }

  return DEFAULT_LOCALE
}

/** Idioma que la persona eligió antes, si existe. */
export function getStoredLocale(): Locale | null {
  if (typeof window === 'undefined') return null

  try {
    return parseLocale(window.localStorage.getItem(LOCALE_STORAGE_KEY))
  } catch {
    return null
  }
}

export function hasStoredLocale(): boolean {
  return getStoredLocale() !== null
}

export function setStoredLocale(locale: Locale): void {
  if (typeof window === 'undefined') return

  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale)
  } catch {
    // Si el navegador bloquea el almacenamiento, seguimos con el idioma elegido
    // durante esta sesión. No mostramos errores técnicos.
  }
}

export function getInitialLocale(): Locale {
  return getStoredLocale() ?? detectBrowserLocale()
}
