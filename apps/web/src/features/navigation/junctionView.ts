import type {
  NavigationLane,
  NavigationManeuver,
  NavigationProgress,
  NavigationSurface,
} from './navigation'

export const COMPLEX_MANEUVER_TYPES = [
  17, 18, 19, 20, 21, 25, 26, 27,
] as const

/** Cada cuánto se revisa la próxima maniobra durante la navegación. */
export const JUNCTION_TRIGGER_CHECK_INTERVAL_MS = 500

export const JUNCTION_VIEW_MODES = ['split', 'fullscreen', 'off'] as const
export const JUNCTION_VIEW_LAYOUTS = [
  'top_bottom',
  'side_by_side',
  'auto',
] as const
export const JUNCTION_VIEW_TRIGGERS = [
  'all_maneuvers',
  'complex_only',
  'manual',
] as const
export const JUNCTION_VIEW_DURATIONS = ['until_passed', '3s', '5s'] as const

export type JunctionViewMode = (typeof JUNCTION_VIEW_MODES)[number]
export type JunctionViewLayout = (typeof JUNCTION_VIEW_LAYOUTS)[number]
export type JunctionViewTrigger = (typeof JUNCTION_VIEW_TRIGGERS)[number]
export type JunctionViewDuration = (typeof JUNCTION_VIEW_DURATIONS)[number]

export type JunctionViewSettings = {
  mode: JunctionViewMode
  layout: JunctionViewLayout
  trigger: JunctionViewTrigger
  distanceM: number
  duration: JunctionViewDuration
}

export const DEFAULT_JUNCTION_VIEW_SETTINGS: JunctionViewSettings = {
  mode: 'split',
  layout: 'auto',
  trigger: 'all_maneuvers',
  distanceM: 200,
  duration: 'until_passed',
}

const MIN_DISTANCE_M = 100
const MAX_DISTANCE_M = 1000

function includes<T extends string>(
  values: readonly T[],
  value: unknown,
): value is T {
  return typeof value === 'string' && values.includes(value as T)
}

/**
 * Limpia lo que venga de la base de datos o del almacenamiento local.
 * En simple: si un valor no es válido, usamos el de fábrica.
 */
export function parseJunctionViewSettings(value: unknown): JunctionViewSettings {
  const source =
    value && typeof value === 'object'
      ? (value as Partial<Record<keyof JunctionViewSettings, unknown>>)
      : {}

  const distance =
    typeof source.distanceM === 'number' && Number.isFinite(source.distanceM)
      ? Math.min(
          MAX_DISTANCE_M,
          Math.max(MIN_DISTANCE_M, Math.round(source.distanceM)),
        )
      : DEFAULT_JUNCTION_VIEW_SETTINGS.distanceM

  return {
    mode: includes(JUNCTION_VIEW_MODES, source.mode)
      ? source.mode
      : DEFAULT_JUNCTION_VIEW_SETTINGS.mode,
    layout: includes(JUNCTION_VIEW_LAYOUTS, source.layout)
      ? source.layout
      : DEFAULT_JUNCTION_VIEW_SETTINGS.layout,
    trigger: includes(JUNCTION_VIEW_TRIGGERS, source.trigger)
      ? source.trigger
      : DEFAULT_JUNCTION_VIEW_SETTINGS.trigger,
    distanceM: distance,
    duration: includes(JUNCTION_VIEW_DURATIONS, source.duration)
      ? source.duration
      : DEFAULT_JUNCTION_VIEW_SETTINGS.duration,
  }
}

export type JunctionControlVisibility = {
  layout: boolean
  trigger: boolean
  distance: boolean
  duration: boolean
}

/**
 * Decide qué controles tienen sentido con el modo y la activación elegidos.
 * En simple: si algo no se usa, se oculta en vez de quedar desactivado.
 */
export function junctionControlVisibility(
  settings: Pick<JunctionViewSettings, 'mode' | 'trigger'>,
): JunctionControlVisibility {
  const enabled = settings.mode !== 'off'

  return {
    layout: settings.mode === 'split',
    trigger: enabled,
    distance: enabled && settings.trigger !== 'manual',
    duration: enabled,
  }
}

/** Compara el borrador con lo guardado para saber si hay cambios pendientes. */
export function junctionSettingsEqual(
  left: JunctionViewSettings,
  right: JunctionViewSettings,
): boolean {
  return (
    left.mode === right.mode &&
    left.layout === right.layout &&
    left.trigger === right.trigger &&
    left.distanceM === right.distanceM &&
    left.duration === right.duration
  )
}

export type JunctionKind =
  | 'roundabout'
  | 'lanes'
  | 'tunnel'
  | 'bridge'
  | 'turn'

export type JunctionDirection =
  | 'left'
  | 'slight-left'
  | 'sharp-left'
  | 'right'
  | 'slight-right'
  | 'sharp-right'
  | 'straight'
  | 'uturn'

export type JunctionCandidate = {
  /** Identificador estable para no repetir la animación en cada lectura. */
  id: string
  kind: JunctionKind
  distance: number
  /** `ahead` cuenta hasta el inicio; `inside` cuenta lo que falta por salir. */
  distanceMode: 'ahead' | 'inside'
  instruction: string
  direction: JunctionDirection
  maneuver?: NavigationManeuver
  surface?: NavigationSurface
  roundaboutExit?: number
  lanes?: NavigationLane[]
}

export type LaneDirection =
  | 'straight'
  | 'left'
  | 'slight-left'
  | 'sharp-left'
  | 'right'
  | 'slight-right'
  | 'sharp-right'
  | 'uturn'
  | 'merge-left'
  | 'merge-right'

export type LaneState = 'recommended' | 'possible' | 'invalid'

const COMPLEX_TYPES = new Set<number>(COMPLEX_MANEUVER_TYPES)

/**
 * Tipos que no representan una decisión visual: inicio, destino, continuar
 * o incorporarse sin giro. En “todas las maniobras” mostramos solo giros.
 */
const NON_VISUAL_TYPES = new Set([0, 1, 2, 3, 4, 7, 8, 22])

const LANE_BITS: Array<{ bit: number; direction: LaneDirection }> = [
  { bit: 4, direction: 'sharp-left' },
  { bit: 8, direction: 'left' },
  { bit: 16, direction: 'slight-left' },
  { bit: 2, direction: 'straight' },
  { bit: 32, direction: 'slight-right' },
  { bit: 64, direction: 'right' },
  { bit: 128, direction: 'sharp-right' },
  { bit: 256, direction: 'uturn' },
  { bit: 512, direction: 'merge-left' },
  { bit: 1024, direction: 'merge-right' },
]

export function isComplexManeuver(type: number): boolean {
  return COMPLEX_TYPES.has(type)
}

export function isRenderableManeuver(type: number): boolean {
  return !NON_VISUAL_TYPES.has(type)
}

export function junctionKindForManeuver(
  maneuver: NavigationManeuver,
): JunctionKind {
  if (maneuver.tunnel) return 'tunnel'
  if (maneuver.bridge) return 'bridge'
  if (maneuver.type === 26 || maneuver.type === 27) return 'roundabout'
  if ([17, 18, 19, 20, 21, 25].includes(maneuver.type)) return 'lanes'
  return 'turn'
}

export function junctionDirectionForManeuver(
  type: number,
): JunctionDirection {
  if ([14].includes(type)) return 'sharp-left'
  if ([16, 39].includes(type)) return 'slight-left'
  if ([3, 15, 19, 21, 24, 38].includes(type)) return 'left'
  if ([11].includes(type)) return 'sharp-right'
  if ([9].includes(type)) return 'slight-right'
  if ([2, 10, 18, 20, 23, 37].includes(type)) return 'right'
  if ([12, 13].includes(type)) return 'uturn'
  return 'straight'
}

export function resolveJunctionLayout(
  layout: JunctionViewLayout,
  viewportWidth: number,
  viewportHeight?: number,
): 'top_bottom' | 'side_by_side' {
  if (layout !== 'auto') return layout
  // En teléfonos en horizontal la altura útil es muy corta: arriba/abajo
  // dejaría el mapa y la escena sin espacio, así que usamos lado a lado.
  const shortLandscape =
    viewportHeight !== undefined &&
    viewportWidth > viewportHeight &&
    viewportHeight < 600
  return viewportWidth >= 1024 || shortLandscape
    ? 'side_by_side'
    : 'top_bottom'
}

export function junctionDisplayMs(duration: JunctionViewDuration): number | null {
  if (duration === '3s') return 3_000
  if (duration === '5s') return 5_000
  return null
}

/** Un túnel o puente activo sigue visible aunque quede lejos de su salida. */
export function isJunctionInRange(
  candidate: JunctionCandidate,
  distanceM: number,
): boolean {
  return (
    candidate.distanceMode === 'inside' || candidate.distance <= distanceM
  )
}

function distanceToSurface(
  surface: NavigationSurface,
  distanceAlong: number,
): { distance: number; mode: 'ahead' | 'inside' } | null {
  if (distanceAlong >= surface.beginDistance && distanceAlong <= surface.endDistance) {
    return {
      distance: Math.max(0, surface.endDistance - distanceAlong),
      mode: 'inside',
    }
  }

  if (surface.beginDistance >= distanceAlong) {
    return {
      distance: surface.beginDistance - distanceAlong,
      mode: 'ahead',
    }
  }

  return null
}

function surfaceCandidate(
  surfaces: NavigationSurface[],
  progress: NavigationProgress,
  settings: JunctionViewSettings,
): JunctionCandidate | null {
  const ranked = surfaces
    .map((surface) => {
      const relative = distanceToSurface(surface, progress.distanceAlong)
      if (!relative) return null
      if (relative.mode === 'ahead' && relative.distance > settings.distanceM) {
        return null
      }
      return { surface, ...relative }
    })
    .filter(
      (
        item,
      ): item is {
        surface: NavigationSurface
        distance: number
        mode: 'ahead' | 'inside'
      } => item !== null,
    )
    .sort((a, b) => {
      if (a.mode !== b.mode) return a.mode === 'inside' ? -1 : 1
      return a.distance - b.distance
    })

  const nearest = ranked[0]
  if (!nearest) return null

  return {
    id: `surface-${nearest.surface.kind}-${nearest.surface.beginIndex}-${nearest.surface.endIndex}`,
    kind: nearest.surface.kind,
    distance: nearest.distance,
    distanceMode: nearest.mode,
    instruction: nearest.surface.name ?? '',
    direction: 'straight',
    surface: nearest.surface,
  }
}

function maneuverCandidate(
  maneuver: NavigationManeuver,
  progress: NavigationProgress,
  settings: JunctionViewSettings,
): JunctionCandidate | null {
  if (!isRenderableManeuver(maneuver.type)) return null

  const visual = isComplexManeuver(maneuver.type) || maneuver.tunnel || maneuver.bridge

  if (settings.trigger === 'complex_only' && !visual) return null

  const distance = Math.max(0, maneuver.beginDistance - progress.distanceAlong)
  if (distance > settings.distanceM) return null

  return {
    id: `maneuver-${maneuver.id}`,
    kind: junctionKindForManeuver(maneuver),
    distance,
    distanceMode: 'ahead',
    instruction: maneuver.instruction,
    direction: junctionDirectionForManeuver(maneuver.type),
    maneuver,
    ...(maneuver.roundaboutExit !== undefined
      ? { roundaboutExit: maneuver.roundaboutExit }
      : {}),
    ...(maneuver.lanes ? { lanes: maneuver.lanes } : {}),
  }
}

/**
 * Elige qué mostrar ahora: una maniobra cercana o el túnel/puente por el que
 * ya estamos pasando. Si hay túnel o puente activo, tiene prioridad.
 */
export function resolveJunctionCandidate(
  progress: NavigationProgress | null,
  surfaces: NavigationSurface[],
  settings: JunctionViewSettings,
): JunctionCandidate | null {
  if (!progress || progress.arrived) return null

  const surface = surfaceCandidate(surfaces, progress, settings)
  if (surface?.distanceMode === 'inside') return surface
  if (settings.trigger === 'manual' && !progress.nextManeuver) {
    return surface
  }

  const maneuver = progress.nextManeuver
    ? maneuverCandidate(progress.nextManeuver, progress, settings)
    : null

  if (surface && (!maneuver || surface.distance <= maneuver.distance)) {
    return surface
  }

  return maneuver ?? surface
}

/**
 * Convierte la máscara de bits de Valhalla en direcciones legibles.
 * El orden va de izquierda a derecha.
 */
export function laneDirections(mask: number): LaneDirection[] {
  if (!Number.isFinite(mask) || mask <= 0) return []
  return LANE_BITS.filter(({ bit }) => (mask & bit) !== 0).map(
    ({ direction }) => direction,
  )
}

function desiredLaneDirection(type: number): LaneDirection {
  const direction = junctionDirectionForManeuver(type)
  return direction
}

/**
 * Valhalla marca con `active` el carril preferido y con `valid` los que
 * sirven. Si no vienen, usamos la dirección de la maniobra como pista.
 */
export function laneState(
  lane: NavigationLane,
  maneuverType: number,
): LaneState {
  if (typeof lane.active === 'number' && lane.active > 0) {
    return 'recommended'
  }

  if (typeof lane.valid === 'number' && lane.valid > 0) {
    return 'possible'
  }

  if (typeof lane.active === 'number' || typeof lane.valid === 'number') {
    return 'invalid'
  }

  const desired = desiredLaneDirection(maneuverType)
  const directions = laneDirections(lane.directions)
  if (directions.includes(desired)) return 'possible'
  if (desired === 'left' && directions.some((item) => item.includes('left'))) {
    return 'possible'
  }
  if (desired === 'right' && directions.some((item) => item.includes('right'))) {
    return 'possible'
  }
  if (desired === 'straight' && directions.includes('straight')) {
    return 'possible'
  }
  return 'invalid'
}

export type NavigationLaneList = readonly NavigationLane[]

export type LaneGuidance = {
  state: LaneState
  /** Sentido que se resalta: el de la maniobra si el carril lo permite. */
  main: LaneDirection
  /** Resto de sentidos permitidos; se dibujan atenuados. */
  others: LaneDirection[]
}

/** Prepara los carriles para dibujarlos, de izquierda a derecha. */
export function laneGuidance(
  lanes: NavigationLaneList,
  maneuverType: number,
): LaneGuidance[] {
  return lanes.map((lane) => {
    const directions = laneDirections(lane.directions)
    const useful = laneDirections((lane.active || lane.valid) ?? 0)
    const desired = desiredLaneDirection(maneuverType)
    const main =
      useful[0] ??
      (directions.includes(desired) ? desired : directions[0]) ??
      'straight'
    return {
      state: laneState(lane, maneuverType),
      main,
      others: directions.filter((direction) => direction !== main),
    }
  })
}
