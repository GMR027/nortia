import type { ValhallaTraceEdge } from '@nortia/shared'
import type { NavigationRoute } from './navigation'

export type SpeedLimitSpan = {
  beginDistance: number
  endDistance: number
  /** Límite publicado en km/h. */
  limit: number
}

/** Margen antes de avisar de que se supera el límite. */
export const SPEED_TOLERANCE_KMH = 5
const MAX_PLAUSIBLE_LIMIT_KMH = 200

function limitOf(edge: ValhallaTraceEdge): number | null {
  const value = edge.speed_limit
  // Valhalla devuelve “unlimited” cuando la vía no tiene límite.
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  return value > 0 && value <= MAX_PLAUSIBLE_LIMIT_KMH ? value : null
}

/** Tramos de la ruta con límite conocido, en metros desde el inicio. */
export function buildSpeedLimits(
  route: NavigationRoute,
  edgesByLeg: ValhallaTraceEdge[][],
): SpeedLimitSpan[] {
  const spans: SpeedLimitSpan[] = []

  edgesByLeg.forEach((edges, legIndex) => {
    const leg = route.legs.find((item) => item.index === legIndex)
    if (!leg) return

    for (const edge of edges) {
      const limit = limitOf(edge)
      const begin = edge.begin_shape_index
      const end = edge.end_shape_index
      if (limit === null || begin === undefined || end === undefined) continue

      const beginDistance = route.cumulative[leg.startIndex + begin]
      const endDistance =
        route.cumulative[Math.min(leg.startIndex + end, leg.endIndex)]
      if (beginDistance === undefined || !(endDistance > beginDistance)) continue

      const previous = spans[spans.length - 1]
      if (
        previous &&
        previous.limit === limit &&
        previous.endDistance === beginDistance
      ) {
        previous.endDistance = endDistance
      } else {
        spans.push({ beginDistance, endDistance, limit })
      }
    }
  })

  return spans
}

/** Límite en este punto de la ruta; `null` si no se conoce. */
export function speedLimitAt(
  spans: SpeedLimitSpan[],
  distanceAlong: number,
): number | null {
  return (
    spans.find(
      (span) =>
        distanceAlong >= span.beginDistance && distanceAlong < span.endDistance,
    )?.limit ?? null
  )
}

export function isOverLimit(speedKmh: number, limit: number | null): boolean {
  return limit !== null && speedKmh > limit + SPEED_TOLERANCE_KMH
}
