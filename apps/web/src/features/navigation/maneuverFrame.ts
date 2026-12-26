import type { JunctionCandidate } from './junctionView'

type Size = { width: number; height: number }

export type ManeuverFrameQuery = {
  layout: 'top_bottom' | 'side_by_side'
  fullscreen: boolean
  candidate: Pick<JunctionCandidate, 'kind' | 'lanes'>
  viewportWidth: number
  viewportHeight: number
}

/** Con un solo carril no hay nada que elegir. */
export function hasLaneChoice(
  candidate: Pick<JunctionCandidate, 'lanes'>,
): boolean {
  return (candidate.lanes?.length ?? 0) > 1
}

function footerKind({ candidate }: ManeuverFrameQuery): string {
  if (hasLaneChoice(candidate)) return 'lanes'
  return candidate.kind === 'tunnel' || candidate.kind === 'bridge'
    ? 'hint'
    : 'none'
}

function frameKey(query: ManeuverFrameQuery): string {
  return [
    query.fullscreen ? 'fullscreen' : query.layout,
    footerKind(query),
    `${query.viewportWidth}x${query.viewportHeight}`,
  ].join(':')
}

const measured = new Map<string, Size>()

/** Guarda el tamaño real del recuadro para que la próxima precarga acierte. */
export function rememberManeuverFrame(
  query: ManeuverFrameQuery,
  size: Size,
): void {
  if (size.width < 60 || size.height < 60) return
  measured.set(frameKey(query), size)
}

/**
 * Tamaño con el que se mostrará la escena. Antes de la primera apertura es una
 * estimación: la imagen puede no servir, pero deja listos estilo y teselas.
 */
export function expectedManeuverFrame(query: ManeuverFrameQuery): Size {
  const known = measured.get(frameKey(query))
  if (known) return known

  const { viewportWidth: width, viewportHeight: height } = query
  const roomy = width >= 640 && height >= 541
  const header = roomy ? 100 : 0
  const footer = footerKind(query) === 'none' ? 0 : 56
  const mapHeight = height - 76

  const estimate = query.fullscreen
    ? { width, height: mapHeight - (roomy ? 152 + header : 0) - footer }
    : query.layout === 'top_bottom'
      ? {
          width: width - (roomy ? 34 : 14),
          height: Math.max(160, height * 0.32) - header - footer - 16,
        }
      : {
          width: Math.max(256, width * 0.34) - (roomy ? 34 : 14),
          height: mapHeight - header - footer - 36,
        }
  return {
    width: Math.max(120, Math.round(estimate.width)),
    height: Math.max(120, Math.round(estimate.height)),
  }
}
