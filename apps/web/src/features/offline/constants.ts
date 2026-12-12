import type { PerformanceProfile } from '../performance/profile'

export const MB = 1024 * 1024

/** La fase 9.1 permite hasta 500 MB por región. */
export const MAX_REGION_BYTES = 500 * MB

/** La cuota total cambia con el perfil de rendimiento del dispositivo. */
export const PROFILE_QUOTA_MB: Record<PerformanceProfile, number> = {
  low: 200,
  medium: 500,
  high: 1000,
}

export function quotaBytesForProfile(profile: PerformanceProfile): number {
  return PROFILE_QUOTA_MB[profile] * MB
}

/** OpenMapTiles sirve teselas vectoriales hasta el zoom 14. */
export const VECTOR_MAX_ZOOM = 14
/** El satélite actual llega al zoom 13. */
export const SATELLITE_MAX_ZOOM = 13
/** El DEM de AWS se usa hasta el zoom 14 para relieve y 3D. */
export const DEM_MAX_ZOOM = 14

/** Rangos de glifos que cubren español y nombres latinos extendidos. */
export const GLYPH_RANGES = ['0-255', '256-511'] as const

/** Estimaciones conservadoras para enseñar el tamaño antes de descargar. */
export const AVERAGE_VECTOR_BYTES = 25 * 1024
export const AVERAGE_SATELLITE_BYTES = 10 * 1024
export const AVERAGE_DEM_BYTES = 25 * 1024
export const GLYPH_RESERVED_BYTES = 512 * 1024

export const DEFAULT_TILEJSON_URL = 'https://tiles.openfreemap.org/planet'
export const DEFAULT_SATELLITE_TEMPLATE =
  'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2020_3857/default/g/{z}/{y}/{x}.jpg'
export const DEFAULT_DEM_TEMPLATE =
  'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
export const DEFAULT_GLYPHS_TEMPLATE =
  'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf'

export const OFFLINE_CACHE_PREFIX = 'nortia-offline'
export const OFFLINE_INDEX_KEY = 'nortia.offline.index.v1'
export const OFFLINE_CANONICAL_ORIGIN = 'https://offline.nortia.local'
