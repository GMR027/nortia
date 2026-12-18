import type { MapStyleName, MapStylePreference } from './MapPreferencesContext'

/** Hora local a partir de la cual se usa el modo nocturno automático. */
export const NIGHT_START_HOUR = 18
/** Hora local a partir de la cual vuelve el estilo de día automático. */
export const DAY_START_HOUR = 6

export function isNightHour(date: Date): boolean {
  const hour = date.getHours()
  return hour >= NIGHT_START_HOUR || hour < DAY_START_HOUR
}

/**
 * Resuelve el estilo efectivo. En modo automático usa Nortia Design durante
 * el día y Noche por la tarde/noche; los estilos manuales no cambian.
 */
export function resolveMapStyle(
  preference: MapStylePreference,
  date: Date,
): MapStyleName {
  if (preference !== 'auto') return preference
  return isNightHour(date) ? 'dark' : 'mercedes'
}
