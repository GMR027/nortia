import { useEffect, useState } from 'react'
import { maneuver3DCaptureKey } from './maneuver3d/capturePlan'
import {
  captureManeuver3D,
  peekManeuver3DCapture,
  type Maneuver3DCapture,
} from './maneuver3dEngine'
import type { ManeuverSceneGeometry } from './maneuverMap'

type Capture3DState = {
  key: string
  capture: Maneuver3DCapture | null
  failed: boolean
}

const INITIAL_STATE: Capture3DState = {
  key: '',
  capture: null,
  failed: false,
}

/**
 * Captura 3D para la vista de maniobra. Solo se ejecuta si `enabled` es true
 * (Mapa 3D inmersivo activo); si falla, expone `failed` para caer al motor 2D.
 */
export function useManeuver3DCapture({
  geometry,
  width,
  height,
  online,
  enabled,
}: {
  geometry: ManeuverSceneGeometry | null
  width: number
  height: number
  online: boolean
  enabled: boolean
}): {
  capture: Maneuver3DCapture | null
  loading: boolean
  failed: boolean
} {
  const roundedWidth = Math.round(width)
  const roundedHeight = Math.round(height)
  const key =
    enabled && geometry
      ? maneuver3DCaptureKey(
          geometry,
          online,
          roundedWidth,
          roundedHeight,
        )
      : ''
  const [state, setState] = useState<Capture3DState>(() => {
    const cached = key ? peekManeuver3DCapture(key) : null
    return cached
      ? { key, capture: cached, failed: false }
      : INITIAL_STATE
  })

  useEffect(() => {
    if (!enabled || !geometry || !key) {
      setState(INITIAL_STATE)
      return
    }

    const cached = peekManeuver3DCapture(key)
    if (cached) {
      setState({ key, capture: cached, failed: false })
      return
    }

    const controller = new AbortController()
    setState((previous) =>
      previous.key === key
        ? previous
        : { key, capture: null, failed: false },
    )

    const timer = window.setTimeout(() => {
      void captureManeuver3D(
        {
          key,
          geometry,
          online,
          width: roundedWidth,
          height: roundedHeight,
        },
        controller.signal,
      )
        .then((capture) => {
          if (controller.signal.aborted) return
          setState({ key, capture, failed: capture === null })
        })
        .catch(() => {
          if (controller.signal.aborted) return
          setState({ key, capture: null, failed: true })
        })
    }, 30)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [enabled, geometry, key, online, roundedHeight, roundedWidth])

  const capture = state.key === key ? state.capture : null
  const failed = Boolean(key) && state.key === key && state.failed
  const loading = Boolean(key) && !capture && !failed

  return { capture, loading, failed }
}
