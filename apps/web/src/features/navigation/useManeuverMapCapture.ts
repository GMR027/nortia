import { useEffect, useRef, useState } from 'react'
import {
  acquireManeuverMapEngine,
  getManeuverMapEngine,
  releaseManeuverMapEngine,
} from './ManeuverMapEngine'
import {
  captureFitsFrame,
  maneuverCaptureKey,
  maneuverContentKey,
  type ManeuverCapture,
  type ManeuverSceneGeometry,
} from './maneuverMap'

type LastCapture = {
  capture: ManeuverCapture
  /** Maniobra a la que pertenece; sus etapas se pueden encadenar. */
  groupId: string
}

export function useManeuverMapCapture({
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
}): {
  capture: ManeuverCapture | null
  loading: boolean
  failed: boolean
} {
  const roundedWidth = Math.round(width)
  const roundedHeight = Math.round(height)
  const request =
    geometry && roundedWidth >= 60 && roundedHeight >= 60
      ? { geometry, online, night, width: roundedWidth, height: roundedHeight }
      : null
  const key = request ? maneuverCaptureKey(request) : ''
  const groupId = geometry?.groupId ?? geometry?.id ?? ''
  const [last, setLast] = useState<LastCapture | null>(null)
  const [failedKey, setFailedKey] = useState('')
  const requestRef = useRef(request)
  requestRef.current = request

  useEffect(() => {
    acquireManeuverMapEngine()
    return () => releaseManeuverMapEngine()
  }, [])

  // `key` resume la petición completa: contenido y tamaño.
  useEffect(() => {
    const current = requestRef.current
    if (!key || !current) return

    const controller = new AbortController()
    const engine = getManeuverMapEngine()
    const run = () => {
      void engine
        .capture({ key, ...current }, controller.signal)
        .catch(() => null)
        .then((capture) => {
          if (controller.signal.aborted) return
          if (capture) setLast({ capture, groupId })
          setFailedKey(capture ? '' : key)
        })
    }

    // La pausa evita capturas intermedias mientras cambia el tamaño.
    const timer = window.setTimeout(run, engine.find(current) ? 0 : 60)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [groupId, key])

  // Mientras llega la siguiente etapa se mantiene la anterior: la escena no
  // vuelve al indicador de carga a mitad de la aproximación.
  const usable =
    request && last?.groupId === groupId && captureFitsFrame(last.capture.frame, request)
      ? last.capture
      : null
  const capture = !request
    ? null
    : usable?.contentKey === maneuverContentKey(request)
      ? usable
      : (getManeuverMapEngine().find(request) ?? usable)
  const failed = Boolean(key) && !capture && failedKey === key
  const loading = Boolean(key) && !capture && !failed

  return { capture, loading, failed }
}
