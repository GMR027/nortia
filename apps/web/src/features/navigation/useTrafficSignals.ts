import { useEffect, useMemo, useRef, useState } from 'react'
import type { CorridorSegmentInput } from './routeCorridor'
import {
  fetchTrafficSignals,
  filterSignalsNearSegments,
  quantizeBBox,
  trafficSignalBBoxForSegments,
  trafficSignalBBoxKey,
  type TrafficSignal,
} from './trafficSignals'

/**
 * Descarga y filtra semáforos OSM cerca del corredor próximo.
 * Si Overpass falla o no hay red, devuelve la caché disponible o una lista vacía.
 */
export function useTrafficSignals(
  segments: CorridorSegmentInput[],
  enabled: boolean,
): TrafficSignal[] {
  const bbox = useMemo(
    () => (enabled ? trafficSignalBBoxForSegments(segments) : null),
    [enabled, segments],
  )
  const quantized = useMemo(
    () => (bbox ? quantizeBBox(bbox) : null),
    [bbox],
  )
  const key = quantized ? trafficSignalBBoxKey(quantized) : null
  const quantizedRef = useRef(quantized)
  quantizedRef.current = quantized
  const [rawSignals, setRawSignals] = useState<TrafficSignal[]>([])

  useEffect(() => {
    if (!enabled || !key) {
      setRawSignals([])
      return
    }

    const targetBBox = quantizedRef.current
    if (!targetBBox) return

    const controller = new AbortController()
    let active = true

    void fetchTrafficSignals(targetBBox, controller.signal)
      .then((result) => {
        if (active) setRawSignals(result)
      })
      .catch(() => {
        if (active) setRawSignals([])
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [enabled, key])

  return useMemo(
    () =>
      enabled
        ? filterSignalsNearSegments(rawSignals, segments)
        : [],
    [enabled, rawSignals, segments],
  )
}
