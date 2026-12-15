import type { JunctionCandidate } from '../navigation/junctionView'
import type { ManeuverSceneGeometry } from '../navigation/maneuverMap'

/** Trazo de la ruta de muestra, en coordenadas porcentuales del mapa. */
export const JUNCTION_PREVIEW_ROUTE_PATH = 'M 8 72 C 30 70 42 48 84 38'

export const JUNCTION_PREVIEW_ROUTE_START = { x: 8, y: 72 } as const
export const JUNCTION_PREVIEW_ROUTE_END = { x: 84, y: 38 } as const

function cubicPoint(
  t: number,
  start: number,
  controlA: number,
  controlB: number,
  end: number,
): number {
  const inverse = 1 - t
  return (
    inverse * inverse * inverse * start +
    3 * inverse * inverse * t * controlA +
    3 * inverse * t * t * controlB +
    t * t * t * end
  )
}

/**
 * Punto del marcador sobre la ruta según el avance de la aproximación (0–1).
 * Se evalúa la misma curva que dibuja el mapa para que el marcador no se salga
 * de la carretera en ningún tamaño de pantalla.
 */
export function junctionPreviewMarkerPoint(progress: number): {
  x: number
  y: number
} {
  const t = Math.min(1, Math.max(0, progress))

  return {
    x: cubicPoint(t, 8, 30, 42, 84),
    y: cubicPoint(t, 72, 70, 48, 38),
  }
}

/**
 * Candidato de muestra para la vista previa de Ajustes.
 * En simple: una glorieta de ejemplo que cambia de distancia al animar.
 */
export function buildJunctionPreviewCandidate(
  instruction: string,
  distance: number,
): JunctionCandidate {
  return {
    id: 'junction-view-preview',
    kind: 'roundabout',
    distance: Math.max(0, Math.round(distance)),
    distanceMode: 'ahead',
    instruction,
    direction: 'right',
    roundaboutExit: 2,
  }
}

/**
 * Escena de muestra para la vista previa de Ajustes: un giro real de La Paz
 * con aproximación desde el sur y salida hacia el este.
 */
export const JUNCTION_PREVIEW_SCENE: ManeuverSceneGeometry = {
  id: 'junction-view-preview',
  kind: 'roundabout',
  route: [
    { lng: -110.3125, lat: 24.141, distance: 0 },
    { lng: -110.3125, lat: 24.14235, distance: 150 },
    { lng: -110.3117, lat: 24.14235, distance: 231 },
  ],
  actionDistance: 150,
  endDistance: 150,
  approachBearing: 0,
  roundaboutExit: 2,
}
