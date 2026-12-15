import { clamp } from './geo'
import type { ManeuverCapture, Point2D } from './maneuverMap'
import { useEffect, useRef, useState } from 'react'

type ManeuverSceneProps = {
  capture: ManeuverCapture
  kind: string
  direction: string
  label: string
  vehicleDistance: number | null
  reduceMotion: boolean
}

function shortestAngleDelta(from: number, to: number): number {
  return ((to - from + 540) % 360) - 180
}

function useSmoothedVehicle(
  target: Point2D & { angle: number } | null,
  reduceMotion: boolean,
) {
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
    const dAngle = deltaAngle

    const tick = (now: number) => {
      const progress = clamp((now - start) / duration, 0, 1)
      const eased = 1 - (1 - progress) ** 3
      const next = {
        x: fromX + dx * eased,
        y: fromY + dy * eased,
        angle: fromAngle + dAngle * eased,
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

export function ManeuverScene({
  capture,
  kind,
  direction,
  label,
  vehicleDistance,
  reduceMotion,
}: ManeuverSceneProps) {
  const { viewWidth, viewHeight, route, routePath } = capture
  const minDim = Math.min(viewWidth, viewHeight)
  const routeCore = clamp(minDim * 0.034, 11, 24)
  const routeCasing = routeCore + clamp(minDim * 0.016, 5, 10)

  const firstDistance = route[0]?.distance ?? 0
  const lastDistance = route[route.length - 1]?.distance ?? firstDistance
  const targetDistance = clamp(
    vehicleDistance ?? firstDistance,
    firstDistance,
    lastDistance,
  )
  const target = route.length > 0 ? route : null
  let vehicleTarget: (Point2D & { angle: number }) | null = null
  let visibleRoutePath = routePath
  if (target) {
    let index = 0
    while (
      index < target.length - 2 &&
      target[index + 1].distance < targetDistance
    ) {
      index += 1
    }
    const a = target[index]
    const b = target[index + 1] ?? a
    const span = b.distance - a.distance
    const fraction = span > 0 ? (targetDistance - a.distance) / span : 0
    const dx = b.x - a.x
    const dy = b.y - a.y
    vehicleTarget = {
      x: a.x + dx * fraction,
      y: a.y + dy * fraction,
      angle: (Math.atan2(dy, dx) * 180) / Math.PI + 90,
    }

    // La ruta visible empieza en el auto, como en la pantalla Mercedes:
    // no dejamos una cola azul detrás del vehículo.
    const visiblePoints: Point2D[] = [vehicleTarget]
    for (let pointIndex = index + 1; pointIndex < target.length; pointIndex += 1) {
      visiblePoints.push(target[pointIndex])
    }
    visibleRoutePath = visiblePoints
      .map(
        (point, pointIndex) =>
          `${pointIndex === 0 ? 'M' : 'L'} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`,
      )
      .join(' ')
  }
  const vehicle = useSmoothedVehicle(vehicleTarget, reduceMotion)

  const showTurnDot =
    capture.actionPoint &&
    kind !== 'tunnel' &&
    kind !== 'bridge' &&
    !(kind === 'turn' && direction === 'straight')

  const arrowSize = clamp(minDim * 0.034, 12, 24)
  const carSize = clamp(minDim * 0.068, 20, 42)
  const haloRadius = clamp(minDim * 0.088, 28, 58)
  const dotRadius = clamp(routeCore * 0.62, 7, 14)

  return (
    <svg
      viewBox={`0 0 ${viewWidth} ${viewHeight}`}
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label={label}
      className="block h-full w-full"
      data-testid="maneuver-map-scene"
    >
      <image
        href={capture.imageUrl}
        x="0"
        y="0"
        width={viewWidth}
        height={viewHeight}
        preserveAspectRatio="none"
      />

      <path
        d={visibleRoutePath}
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.94"
        strokeWidth={routeCasing}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={visibleRoutePath}
        fill="none"
        stroke="#1e50b5"
        strokeWidth={routeCore}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={visibleRoutePath}
        fill="none"
        stroke="#7eb3ff"
        strokeOpacity="0.55"
        strokeWidth={Math.max(1.5, routeCore * 0.16)}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {showTurnDot && capture.actionPoint ? (
        <g
          transform={`translate(${capture.actionPoint.x} ${capture.actionPoint.y})`}
        >
          <circle
            r={dotRadius + 2.5}
            fill="#ffffff"
            opacity="0.95"
          />
          <circle r={dotRadius} fill="#8ec5ff" />
        </g>
      ) : null}

      <path
        d={`M 0 ${-arrowSize * 1.25} L ${arrowSize} ${arrowSize * 0.7} L 0 ${arrowSize * 0.18} L ${-arrowSize} ${arrowSize * 0.7} Z`}
        transform={`translate(${capture.arrow.x} ${capture.arrow.y}) rotate(${capture.arrow.angle})`}
        fill="#1e50b5"
        stroke="#ffffff"
        strokeWidth={Math.max(1.5, arrowSize * 0.14)}
        strokeLinejoin="round"
      />

      {vehicle ? (
        <g
          data-testid="maneuver-vehicle-marker"
          data-vehicle-distance={targetDistance.toFixed(2)}
          transform={`translate(${vehicle.x} ${vehicle.y}) rotate(${vehicle.angle})`}
        >
          <circle
            r={haloRadius}
            fill="rgba(255,255,255,0.28)"
            stroke="rgba(88,96,105,0.45)"
            strokeWidth={Math.max(1.4, minDim * 0.0035)}
          />
          <path
            d={`M 0 ${-carSize} L ${carSize * 0.62} ${carSize * 0.72} L 0 ${carSize * 0.36} L ${-carSize * 0.62} ${carSize * 0.72} Z`}
            fill="#e5484d"
            stroke="#ffffff"
            strokeWidth={Math.max(2, carSize * 0.12)}
            strokeLinejoin="round"
          />
          <path
            d={`M 0 ${-carSize} L 0 ${carSize * 0.36}`}
            stroke="#ffb3b6"
            strokeWidth={Math.max(1, carSize * 0.07)}
            opacity="0.75"
          />
        </g>
      ) : null}
    </svg>
  )
}
