import { useEffect, useRef, useState } from 'react'
import { clamp } from './geo'

export type VehicleMarkerPose = {
  x: number
  y: number
  angle: number
}

function shortestAngleDelta(from: number, to: number): number {
  return ((to - from + 540) % 360) - 180
}

/** Interpola posición y rumbo sin saltos entre lecturas del GPS. */
export function useSmoothedVehicle(
  target: VehicleMarkerPose | null,
  reduceMotion: boolean,
): VehicleMarkerPose | null {
  const [current, setCurrent] = useState(target)
  const currentRef = useRef(target)

  useEffect(() => {
    if (!target) {
      setCurrent(null)
      currentRef.current = null
      return
    }

    const from = currentRef.current
    if (!from || reduceMotion) {
      const next = { x: target.x, y: target.y, angle: target.angle }
      currentRef.current = next
      setCurrent(next)
      return
    }

    let frame = 0
    const start = performance.now()
    const duration = 420
    const fromX = from.x
    const fromY = from.y
    const fromAngle = from.angle
    const deltaAngle = shortestAngleDelta(fromAngle, target.angle)
    const dx = target.x - fromX
    const dy = target.y - fromY

    const tick = (now: number) => {
      const progress = clamp((now - start) / duration, 0, 1)
      const eased = 1 - (1 - progress) ** 3
      const next = {
        x: fromX + dx * eased,
        y: fromY + dy * eased,
        angle: fromAngle + deltaAngle * eased,
      }
      currentRef.current = next
      setCurrent(next)
      if (progress < 1) frame = window.requestAnimationFrame(tick)
    }

    frame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frame)
  }, [reduceMotion, target?.angle, target?.x, target?.y])

  return current
}
