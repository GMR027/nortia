export const MARKER_PRESETS = [
  'arrow_red',
  'car_top',
  'suv_top',
  'car_blue_coupe',
  'car_red_coupe',
  'suv_blue',
  'bike_top',
  'bike_basket',
  'bike_green',
  'bike_black',
  'moto_top',
  'moto_white',
  'scooter_yellow',
  'scooter_blue',
  'truck_top',
  'pedestrian',
  'custom_png',
] as const

export const MARKER_ANCHORS = ['center', 'top', 'bottom'] as const

export type MarkerPreset = (typeof MARKER_PRESETS)[number]
export type MarkerAnchor = (typeof MARKER_ANCHORS)[number]

export type MarkerSettings = {
  preset: MarkerPreset
  customPath: string | null
  anchor: MarkerAnchor
  scale: number
  rotation: boolean
}

export const DEFAULT_MARKER_SETTINGS: MarkerSettings = {
  preset: 'arrow_red',
  customPath: null,
  anchor: 'center',
  scale: 1,
  rotation: true,
}

export const MARKER_MIN_SCALE = 0.5
export const MARKER_MAX_SCALE = 2
export const MARKER_MAX_BYTES = 2 * 1024 * 1024
export const MARKER_MIN_DIMENSION = 64
export const MARKER_MAX_DIMENSION = 1024
export const MARKER_TARGET_SIZE = 256
export const MARKER_REFERENCE_SIZE = 64
export const MARKER_ALLOWED_TYPES = ['image/png', 'image/webp'] as const

function includes<T extends string>(
  values: readonly T[],
  value: unknown,
): value is T {
  return typeof value === 'string' && values.includes(value as T)
}

/**
 * Limpia lo que venga de Supabase o de la caché local.
 * Si un valor no es válido, usamos el de fábrica.
 */
export function parseMarkerSettings(value: unknown): MarkerSettings {
  const source =
    value && typeof value === 'object'
      ? (value as Partial<Record<keyof MarkerSettings, unknown>>)
      : {}

  const scale =
    typeof source.scale === 'number' && Number.isFinite(source.scale)
      ? Math.min(
          MARKER_MAX_SCALE,
          Math.max(MARKER_MIN_SCALE, Math.round(source.scale * 10) / 10),
        )
      : DEFAULT_MARKER_SETTINGS.scale

  const customPath =
    typeof source.customPath === 'string' &&
    source.customPath.trim().length > 0 &&
    source.customPath.length <= 512
      ? source.customPath.trim()
      : null

  return {
    preset: includes(MARKER_PRESETS, source.preset)
      ? source.preset
      : DEFAULT_MARKER_SETTINGS.preset,
    customPath,
    anchor: includes(MARKER_ANCHORS, source.anchor)
      ? source.anchor
      : DEFAULT_MARKER_SETTINGS.anchor,
    scale,
    rotation:
      typeof source.rotation === 'boolean'
        ? source.rotation
        : DEFAULT_MARKER_SETTINGS.rotation,
  }
}

export function markerHasCustomImage(settings: MarkerSettings): boolean {
  return settings.preset === 'custom_png' && Boolean(settings.customPath)
}

export function markerIsImageAllowed(type: string): boolean {
  return (MARKER_ALLOWED_TYPES as readonly string[]).includes(type)
}
