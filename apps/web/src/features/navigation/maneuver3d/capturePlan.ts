import type { ManeuverSceneGeometry } from '../maneuverMap'
import type { SceneOptions } from './types'

/** Tiempo máximo para conseguir teselas, DEM y render antes de caer al motor 2D. */
export const MANEUVER_3D_TIMEOUT_MS = 6500
/** Debajo de este tamaño no vale la pena lanzar una captura 3D. */
export const MANEUVER_3D_MIN_FRAME = 60
/** Zoom preferido y caídas disponibles en caché offline. */
export const MANEUVER_3D_ZOOMS = [14, 13, 12] as const

const MAX_LOGICAL_SIDE = 900
const MAX_PIXEL_SIDE = 1600

export type TileCoordinates = {
  z: number
  x: number
  y: number
}

/** Clave estable de captura: cambia con maniobra, red, tamaño o motor. */
export function maneuver3DCaptureKey(
  geometry: ManeuverSceneGeometry,
  online: boolean,
  width: number,
  height: number,
): string {
  const roundedWidth = Math.round(width)
  const roundedHeight = Math.round(height)
  if (roundedWidth < MANEUVER_3D_MIN_FRAME || roundedHeight < MANEUVER_3D_MIN_FRAME) {
    return ''
  }
  return `${geometry.id}:${online ? 'online' : 'offline'}:${roundedWidth}x${roundedHeight}:3d`
}

/**
 * Extrae z/x/y del final de una URL de tesela:
 * OpenFreeMap (`.../14/3171/7059.pbf`), Terrarium (`.../14/3171/7059.png`)
 * o marcadores `nortia://vector/14/3171/7059`.
 */
export function parseTileCoordinates(url: string): TileCoordinates | null {
  const match = /\/(\d+)\/(\d+)\/(\d+)(?:\.\w+)?(?:[?#].*)?$/.exec(url)
  if (!match) return null
  const z = Number(match[1])
  const x = Number(match[2])
  const y = Number(match[3])
  if (
    !Number.isInteger(z) ||
    !Number.isInteger(x) ||
    !Number.isInteger(y) ||
    z < 0 ||
    z > 24 ||
    x < 0 ||
    y < 0 ||
    x >= 2 ** z ||
    y >= 2 ** z
  ) {
    return null
  }
  return { z, x, y }
}

/**
 * Ajusta el tamaño lógico y el DPR para no crear lienzos gigantes en pantallas
 * grandes o móviles de alta densidad, manteniendo la relación de aspecto.
 */
export function resolve3DRenderRequest(
  width: number,
  height: number,
  devicePixelRatio: number,
): { width: number; height: number; pixelRatio: number } {
  const logicalWidth = Math.max(160, Math.round(width || 320))
  const logicalHeight = Math.max(160, Math.round(height || 320))
  const fit = Math.min(
    1,
    MAX_LOGICAL_SIDE / Math.max(logicalWidth, logicalHeight),
  )
  const scaledWidth = Math.max(160, Math.round(logicalWidth * fit))
  const scaledHeight = Math.max(160, Math.round(logicalHeight * fit))
  const dpr =
    Number.isFinite(devicePixelRatio) && devicePixelRatio > 0
      ? Math.min(2, Math.max(1, devicePixelRatio))
      : 1
  const capped = Math.min(
    dpr,
    Math.max(1, MAX_PIXEL_SIDE / Math.max(scaledWidth, scaledHeight)),
  )
  const pixelRatio = Math.max(1, Math.floor(capped * 100) / 100)
  return { width: scaledWidth, height: scaledHeight, pixelRatio }
}

export type ProjectedRoutePoint = {
  distance: number
  x: number
  y: number
}

export type ProjectedVehicle = {
  x: number
  y: number
  /** Grados de rotación para el marcador (0 apunta hacia arriba). */
  angle: number
}

/**
 * Ubica el vehículo sobre la ruta proyectada de la lámina 3D.
 * Interpola por distancia y calcula el rumbo con el segmento actual.
 */
export function locateVehicleOnProjectedPath(
  points: ProjectedRoutePoint[],
  distance: number,
): ProjectedVehicle | null {
  if (points.length === 0) return null
  if (points.length === 1) {
    return { x: points[0].x, y: points[0].y, angle: 0 }
  }
  const first = points[0]
  const last = points[points.length - 1]
  const target = Math.min(last.distance, Math.max(first.distance, distance))
  let index = 0
  while (
    index < points.length - 2 &&
    points[index + 1].distance < target
  ) {
    index += 1
  }
  const a = points[index]
  const b = points[index + 1] ?? a
  const span = b.distance - a.distance
  const t = span > 1e-9 ? (target - a.distance) / span : 0
  const clampedT = Math.min(1, Math.max(0, t))
  const dx = b.x - a.x
  const dy = b.y - a.y
  const angle =
    span > 1e-9 && Math.hypot(dx, dy) > 1e-6
      ? (Math.atan2(dy, dx) * 180) / Math.PI + 90
      : 0
  return {
    x: a.x + dx * clampedT,
    y: a.y + dy * clampedT,
    angle,
  }
}

export type JunctionSceneRenderer = '3d' | 'map' | 'fallback' | 'loading'

/**
 * Decide qué lámina mostrar en JunctionView. La 3D solo aparece si hay
 * captura 3D; si no, se conserva el orden actual del motor 2D.
 */
export function resolveJunctionSceneRenderer(params: {
  hasScene: boolean
  capture3D: boolean
  capture2D: boolean
  failed2D: boolean
}): JunctionSceneRenderer {
  if (params.capture3D) return '3d'
  if (params.capture2D) return 'map'
  if (!params.hasScene || params.failed2D) return 'fallback'
  return 'loading'
}

/** Opciones visuales para la maniobra real (independientes del tamaño). */
export function maneuver3DRenderOptions(
  geometry: ManeuverSceneGeometry,
): SceneOptions {
  const longStructure =
    geometry.kind === 'bridge' || geometry.kind === 'tunnel'
  return {
    theme: 'infra',
    camera: 'auto',
    contextMeters: longStructure ? 150 : 100,
  }
}
