import { useEffect } from 'react'
import {
  acquireManeuverMapEngine,
  getManeuverMapEngine,
  releaseManeuverMapEngine,
} from './ManeuverMapEngine'
import {
  maneuverCaptureKey,
  type ManeuverSceneGeometry,
} from './maneuverMap'

const MIN_LEAD_METERS = 200
const LEAD_SECONDS = 12

/** Metros extra con los que se empieza a preparar la escena. */
export function prefetchLeadMeters(speed: number | null | undefined): number {
  return Math.max(MIN_LEAD_METERS, (speed ?? 0) * LEAD_SECONDS)
}

/** Prepara en segundo plano la captura que se necesitará a continuación. */
export function useManeuverPrefetch({
  geometry,
  width,
  height,
  online,
  night,
}: {
  geometry: ManeuverSceneGeometry | null
  width: number
  height: number
  online: boolean
  night: boolean
}): void {
  const active = geometry !== null

  useEffect(() => {
    if (!active) return
    acquireManeuverMapEngine()
    return () => {
      getManeuverMapEngine().cancelPrefetch()
      releaseManeuverMapEngine()
    }
  }, [active])

  useEffect(() => {
    if (!geometry) return
    const request = { geometry, online, night, width, height }
    // Deja pasar antes la captura visible, que arranca a los 60 ms.
    const timer = window.setTimeout(() => {
      getManeuverMapEngine().prefetch({
        key: maneuverCaptureKey(request),
        ...request,
      })
    }, 150)
    return () => window.clearTimeout(timer)
  }, [geometry, height, night, online, width])
}
