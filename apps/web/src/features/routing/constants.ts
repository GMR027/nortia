import type { ActiveTravelMode } from '@nortia/shared'

export const MAX_ROUTE_POINTS = 5
export const ELEVATION_INTERVAL_METERS = 30

export const VALHALLA_BASE_URL =
  import.meta.env.VITE_VALHALLA_URL?.trim() || '/valhalla'

/** Color de la línea en el mapa, por modo. */
export const ROUTE_COLORS: Record<ActiveTravelMode, string> = {
  walk: '#2f9e6f',
  bike: '#38bdf8',
  car: '#1d4ed8',
}

/** Color de los controles de la app (un poco más claro para el auto). */
export const ROUTE_UI_COLORS: Record<ActiveTravelMode, string> = {
  walk: '#2f9e6f',
  bike: '#38bdf8',
  car: '#2563eb',
}
