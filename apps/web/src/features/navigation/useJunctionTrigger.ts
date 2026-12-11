import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { NavigationProgress, NavigationSurface } from './navigation'
import {
  JUNCTION_TRIGGER_CHECK_INTERVAL_MS,
  isJunctionInRange,
  junctionDisplayMs,
  resolveJunctionCandidate,
  type JunctionCandidate,
  type JunctionViewSettings,
} from './junctionView'

type UseJunctionTriggerOptions = {
  progress: NavigationProgress | null
  surfaces: NavigationSurface[]
  settings: JunctionViewSettings
  ready: boolean
  active: boolean
}

export type JunctionTriggerState = {
  candidate: JunctionCandidate | null
  visible: boolean
  manualAvailable: boolean
  openManual: () => void
  hide: () => void
}

/**
 * Revisa cada 500 ms si toca enseñar la vista de maniobra. No bloquea la
 * navegación: como mucho cambia la presentación.
 */
export function useJunctionTrigger({
  progress,
  surfaces,
  settings,
  ready,
  active,
}: UseJunctionTriggerOptions): JunctionTriggerState {
  const candidate = useMemo(
    () => resolveJunctionCandidate(progress, surfaces, settings),
    [progress, settings, surfaces],
  )
  const [autoVisible, setAutoVisible] = useState(false)
  const [manualVisible, setManualVisible] = useState(false)
  const [timedOutId, setTimedOutId] = useState<string | null>(null)
  const candidateRef = useRef(candidate)
  const settingsRef = useRef(settings)
  const readyRef = useRef(ready)
  const activeRef = useRef(active)
  const timedOutRef = useRef(timedOutId)
  const enabled = settings.mode !== 'off'

  useEffect(() => {
    candidateRef.current = candidate
  }, [candidate])

  useEffect(() => {
    settingsRef.current = settings
  }, [settings])

  useEffect(() => {
    readyRef.current = ready
  }, [ready])

  useEffect(() => {
    activeRef.current = active
  }, [active])

  useEffect(() => {
    timedOutRef.current = timedOutId
  }, [timedOutId])

  // Al cambiar de maniobra/túnel se vuelve a habilitar la vista.
  useEffect(() => {
    setAutoVisible(false)
    setManualVisible(false)
    setTimedOutId(null)
  }, [candidate?.id])

  useEffect(() => {
    if (settings.trigger !== 'manual') return

    if (!enabled || !active || !ready || !candidate) {
      setManualVisible(false)
    }
  }, [active, candidate, enabled, ready, settings.trigger])

  // El intervalo de verdad: mira la próxima maniobra y el túnel/puente.
  useEffect(() => {
    if (!enabled) {
      setAutoVisible(false)
      setManualVisible(false)
      return
    }

    const tick = () => {
      if (!readyRef.current || !activeRef.current) {
        setAutoVisible(false)
        return
      }

      if (settingsRef.current.trigger === 'manual') {
        setAutoVisible(false)
        return
      }

      const current = candidateRef.current
      if (!current) {
        setAutoVisible(false)
        return
      }

      if (timedOutRef.current === current.id) {
        setAutoVisible(false)
        return
      }

      setAutoVisible(
        isJunctionInRange(current, settingsRef.current.distanceM),
      )
    }

    tick()
    const timer = window.setInterval(tick, JUNCTION_TRIGGER_CHECK_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [enabled])

  // Duración limitada: 3 s o 5 s. Hasta pasar no se pone temporizador.
  useEffect(() => {
    if (!enabled || !active || !ready || !candidate) return

    const visibleNow =
      settings.trigger === 'manual' ? manualVisible : autoVisible
    if (!visibleNow) return

    const ms = junctionDisplayMs(settings.duration)
    if (ms === null) return

    const timer = window.setTimeout(() => {
      setTimedOutId(candidate.id)
      setAutoVisible(false)
      setManualVisible(false)
    }, ms)

    return () => window.clearTimeout(timer)
  }, [
    active,
    autoVisible,
    candidate,
    enabled,
    manualVisible,
    ready,
    settings.duration,
    settings.trigger,
  ])

  const openManual = useCallback(() => {
    if (
      settings.mode === 'off' ||
      settings.trigger !== 'manual' ||
      !candidate ||
      !active ||
      !ready
    ) {
      return
    }

    setManualVisible(true)
  }, [active, candidate, ready, settings.mode, settings.trigger])

  const hide = useCallback(() => {
    if (candidate) setTimedOutId(candidate.id)
    setAutoVisible(false)
    setManualVisible(false)
  }, [candidate])

  const visible =
    enabled &&
    ready &&
    active &&
    (settings.trigger === 'manual' ? manualVisible : autoVisible)

  return {
    candidate,
    visible,
    manualAvailable:
      enabled && ready && active && settings.trigger === 'manual' && Boolean(candidate),
    openManual,
    hide,
  }
}
