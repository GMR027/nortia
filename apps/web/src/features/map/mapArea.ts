import { APP_NAME } from '@nortia/shared'
import type { GeocodeArea } from '../routing/nominatim'

/** Texto del panel: "Ciudad, Estado" o el nombre de la app como respaldo. */
export function formatMapArea(area: GeocodeArea | null | undefined): string {
  if (!area) return APP_NAME
  return area.state ? `${area.city}, ${area.state}` : area.city
}
