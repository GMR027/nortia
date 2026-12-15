import { useEffect, useRef, useState } from 'react'
import {
  acquireManeuverMapEngine,
  releaseManeuverMapEngine,
} from './ManeuverMapEngine'
import type {
  ManeuverCapture,
  ManeuverSceneGeometry,
} from './maneuverMap'

type CaptureState = {
  key: string
  capture: ManeuverCapture | null
  failed: boolean
}

const INITIAL_STATE: CaptureState = {
  key: '',
  capture: null,
  failed: false,
}

export function useManeuverMapCapture({
  geometry,
  width,
  height,
  online,
}: {
  geometry: ManeuverSceneGeometry | null
  width: number
  height: number
  online: boolean
}): {
  capture: ManeuverCapture | null
  loading: boolean
  failed: boolean
} {
  const roundedWidth = Math.round(width)
  const roundedHeight = Math.round(height)
  const key =
    geometry && roundedWidth >= 60 && roundedHeight >= 60
      ? `${geometry.id}:${online ? 'online' : 'offline'}:${roundedWidth}x${roundedHeight}`
      : ''
  const engineRef = useRef<ReturnType<typeof acquireManeuverMapEngine> | null>(
    null,
  )
  if (!engineRef.current) engineRef.current = acquireManeuverMapEngine()
  const [state, setState] = useState<CaptureState>(() => {
    const cached = key ? engineRef.current?.peek(key) ?? null : null
    return cached
      ? { key, capture: cached, failed: false }
      : INITIAL_STATE
  })

  useEffect(() => {
    if (!geometry || !key) {
      setState(INITIAL_STATE)
      return
    }

    const engine = engineRef.current
    if (!engine) return
    const controller = new AbortController()
    const request = {
      key,
      geometry,
      online,
      width: roundedWidth,
      height: roundedHeight,
    }

    setState((previous) =>
      previous.key === key
        ? previous
        : { key, capture: null, failed: false },
    )

    const timer = window.setTimeout(() => {
      void engine
        .capture(request, controller.signal)
        .then((capture) => {
          if (controller.signal.aborted) return
          setState({
            key,
            capture,
            failed: capture === null,
          })
        })
        .catch(() => {
          if (controller.signal.aborted) return
          setState({ key, capture: null, failed: true })
        })
    }, 60)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [geometry, key, online, roundedHeight, roundedWidth])

  useEffect(() => () => releaseManeuverMapEngine(), [])

  const capture = state.key === key ? state.capture : null
  const failed = state.key === key && state.failed
  const loading = Boolean(key) && !capture && !failed

  return { capture, loading, failed }
}
