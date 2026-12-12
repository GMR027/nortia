import type { JunctionCandidate } from '../navigation/junctionView'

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
