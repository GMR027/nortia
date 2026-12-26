import { useId } from 'react'
import { clamp } from './geo'
import type { ManeuverCapture, Point2D } from './maneuverMap'
import { useSmoothedVehicle } from './useSmoothedVehicle'
import { MarkerVisual } from '../marker/MarkerVisual'
import { useMarkerSettings } from '../marker/useMarkerSettings'
import type { MarkerAnchor } from '../marker/types'

type ManeuverSceneProps = {
  capture: ManeuverCapture
  /** Tamaño real del recuadro; puede diferir un poco del de la captura. */
  frame: { width: number; height: number }
  kind: string
  direction: string
  label: string
  vehicleDistance: number | null
  vehicleAccuracy?: number | null
  reduceMotion: boolean
  night?: boolean
}

type RouteCue = {
  x: number
  y: number
  angle: number
}

function directionCues(points: Point2D[], spacing: number): RouteCue[] {
  if (points.length < 2) return []
  const segments: Array<{
    start: Point2D
    end: Point2D
    length: number
    startDistance: number
    angle: number
  }> = []
  let total = 0
  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index]
    const end = points[index + 1]
    const dx = end.x - start.x
    const dy = end.y - start.y
    const length = Math.hypot(dx, dy)
    if (length < 0.1) continue
    segments.push({
      start,
      end,
      length,
      startDistance: total,
      angle: (Math.atan2(dy, dx) * 180) / Math.PI + 90,
    })
    total += length
  }
  if (total < 55) return []

  const cues: RouteCue[] = []
  // Mantiene despejados el auto y el cruce; las marcas aparecen en la
  // aproximación y continúan sobre la salida para comunicar el sentido.
  for (
    let target = Math.min(42, total * 0.22);
    target < total - 20 && cues.length < 12;
    target += spacing
  ) {
    const segment = segments.find(
      (candidate) =>
        target >= candidate.startDistance &&
        target <= candidate.startDistance + candidate.length,
    )
    if (!segment) continue
    const fraction = (target - segment.startDistance) / segment.length
    cues.push({
      x: segment.start.x + (segment.end.x - segment.start.x) * fraction,
      y: segment.start.y + (segment.end.y - segment.start.y) * fraction,
      angle: segment.angle,
    })
  }
  return cues
}

function markerAnchorTransform(anchor: MarkerAnchor): string {
  if (anchor === 'top') return 'translate(-50%, 0)'
  if (anchor === 'bottom') return 'translate(-50%, -100%)'
  return 'translate(-50%, -50%)'
}

export function ManeuverScene({
  capture,
  frame,
  kind,
  direction,
  label,
  vehicleDistance,
  vehicleAccuracy = null,
  reduceMotion,
  night = false,
}: ManeuverSceneProps) {
  const markerId = useId().replace(/:/g, '')
  const { settings: markerSettings, imageUrl: markerImageUrl } =
    useMarkerSettings()
  const { viewWidth, viewHeight, route, routePath } = capture
  // Mismo ajuste que `object-cover` y `slice`, para colocar el marcador encima.
  const cover = Math.max(frame.width / viewWidth, frame.height / viewHeight)
  const offsetX = (frame.width - viewWidth * cover) / 2
  const offsetY = (frame.height - viewHeight * cover) / 2
  const minDim = Math.min(viewWidth, viewHeight)
  const routeCore = clamp(minDim * 0.033, 10, 23)
  const routeCasing = routeCore + clamp(minDim * 0.015, 5, 9)

  const firstDistance = route[0]?.distance ?? 0
  const lastDistance = route[route.length - 1]?.distance ?? firstDistance
  const targetDistance = clamp(
    vehicleDistance ?? firstDistance,
    firstDistance,
    lastDistance,
  )
  const target = route.length > 0 ? route : null
  let vehicleTarget: (Point2D & { angle: number }) | null = null
  let visiblePoints: Point2D[] = route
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

    // La ruta visible empieza en el auto, no deja una cola detrás del marcador.
    visiblePoints = [vehicleTarget]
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

  const vignette = night ? '#01060c' : '#243b4a'
  const arrowSize = clamp(minDim * 0.034, 12, 24)
  const haloRadius = clamp(minDim * 0.088, 29, 59)
  const dotRadius = clamp(routeCore * 0.62, 7, 14)
  const markerSize = 58 * markerSettings.scale
  const cues = directionCues(visiblePoints, clamp(minDim * 0.14, 34, 58))
  const actionDistanceFromVehicle =
    capture.actionPoint && vehicle
      ? Math.hypot(
          capture.actionPoint.x - vehicle.x,
          capture.actionPoint.y - vehicle.y,
        )
      : Number.POSITIVE_INFINITY
  const showTurnDot =
    capture.actionPoint &&
    kind !== 'tunnel' &&
    kind !== 'bridge' &&
    !(kind === 'turn' && direction === 'straight') &&
    actionDistanceFromVehicle > haloRadius * 1.15

  return (
    <div
      role="img"
      aria-label={label}
      className="relative h-full w-full overflow-hidden"
      data-testid="maneuver-map-scene"
    >
      <img
        src={capture.imageUrl}
        alt=""
        aria-hidden="true"
        draggable={false}
        className="absolute inset-0 h-full w-full select-none object-cover"
      />
      <svg
        viewBox={`0 0 ${viewWidth} ${viewHeight}`}
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <defs>
          {/* En unidades de la vista: con las relativas al trazo, una recta
              vertical tiene ancho 0 y el navegador no la pinta. */}
          <linearGradient
            id={`${markerId}-route`}
            gradientUnits="userSpaceOnUse"
            x1="0"
            y1="0"
            x2={viewWidth * 0.5}
            y2={viewHeight}
          >
            <stop offset="0%" stopColor="#52b7ff" />
            <stop offset="45%" stopColor="#2878f5" />
            <stop offset="100%" stopColor="#1749ba" />
          </linearGradient>
          <radialGradient id={`${markerId}-map-vignette`}>
            <stop offset="48%" stopColor={vignette} stopOpacity="0" />
            <stop offset="100%" stopColor={vignette} stopOpacity={night ? 0.34 : 0.12} />
          </radialGradient>
          <filter
            id={`${markerId}-route-glow`}
            filterUnits="userSpaceOnUse"
            x="0"
            y="0"
            width={viewWidth}
            height={viewHeight}
          >
            <feGaussianBlur stdDeviation={Math.max(3, routeCore * 0.48)} />
          </filter>
        </defs>
        <rect
          x="0"
          y="0"
          width={viewWidth}
          height={viewHeight}
          fill={`url(#${markerId}-map-vignette)`}
        />

      <path
        d={visibleRoutePath}
        fill="none"
        stroke="#318cff"
        strokeOpacity="0.42"
        strokeWidth={routeCasing * 2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        filter={`url(#${markerId}-route-glow)`}
      />
      <path
        d={visibleRoutePath}
        fill="none"
        stroke="#112746"
        strokeOpacity="0.86"
        strokeWidth={routeCasing + 4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={visibleRoutePath}
        fill="none"
        stroke="#f8fcff"
        strokeOpacity="0.97"
        strokeWidth={routeCasing}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={visibleRoutePath}
        fill="none"
        stroke={`url(#${markerId}-route)`}
        strokeWidth={routeCore}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={visibleRoutePath}
        fill="none"
        stroke="#c6edff"
        strokeOpacity="0.68"
        strokeWidth={Math.max(1.6, routeCore * 0.13)}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={`${routeCore * 0.18} ${routeCore * 1.65}`}
        className={reduceMotion ? undefined : 'junction-dash-flow'}
      />

      {cues.map((cue, index) => (
        <path
          key={`cue-${index}`}
          d="M 0 -7 L 5.2 0 L 1.65 0 L 0 -2.35 L -1.65 0 L -5.2 0 Z"
          transform={`translate(${cue.x.toFixed(2)} ${cue.y.toFixed(2)}) rotate(${cue.angle.toFixed(2)})`}
          fill="#effaff"
          fillOpacity="0.9"
          stroke="#1761be"
          strokeOpacity="0.55"
          strokeWidth="0.8"
          data-testid="maneuver-route-cue"
        />
      ))}

      {showTurnDot && capture.actionPoint ? (
        <g
          transform={`translate(${capture.actionPoint.x} ${capture.actionPoint.y})`}
          data-testid="maneuver-action-marker"
        >
          <circle r={dotRadius * 2.35} fill="rgba(255,196,45,0.2)" />
          <circle
            r={dotRadius * 1.55}
            fill="#fffdf7"
            stroke="#e9ad21"
            strokeWidth={Math.max(1.5, dotRadius * 0.2)}
          />
          <circle r={dotRadius * 0.72} fill="#f3b91e" />
          <circle
            r={dotRadius * 2.1}
            fill="none"
            stroke="#fff9e6"
            strokeOpacity="0.9"
            strokeWidth="1.25"
            strokeDasharray="2.5 4"
          />
        </g>
      ) : null}

      <g
        transform={`translate(${capture.arrow.x} ${capture.arrow.y}) rotate(${capture.arrow.angle})`}
        data-testid="maneuver-destination-arrow"
      >
        <path
          d={`M 0 ${-arrowSize * 1.28} L ${arrowSize * 0.96} ${arrowSize * 0.65} L 0 ${arrowSize * 0.12} L ${-arrowSize * 0.96} ${arrowSize * 0.65} Z`}
          fill="#102746"
          stroke="#ffffff"
          strokeWidth={Math.max(2, arrowSize * 0.22)}
          strokeLinejoin="round"
        />
        <path
          d={`M 0 ${-arrowSize * 0.94} L ${arrowSize * 0.57} ${arrowSize * 0.4} L 0 ${arrowSize * 0.08} L ${-arrowSize * 0.57} ${arrowSize * 0.4} Z`}
          fill="#42a7ff"
        />
      </g>

      </svg>
      {vehicle ? (
        <div
          data-testid="maneuver-vehicle-marker"
          data-vehicle-distance={targetDistance.toFixed(2)}
          data-marker-preset={markerSettings.preset}
          data-marker-anchor={markerSettings.anchor}
          data-marker-scale={markerSettings.scale}
          className="pointer-events-none absolute z-[2]"
          style={{
            left: offsetX + vehicle.x * cover,
            top: offsetY + vehicle.y * cover,
            width: markerSize,
            height: markerSize,
            transform: markerAnchorTransform(markerSettings.anchor),
          }}
        >
          <MarkerVisual
            settings={markerSettings}
            imageUrl={markerImageUrl}
            bearing={markerSettings.rotation ? vehicle.angle : null}
            accuracy={vehicleAccuracy}
            night={night}
          />
        </div>
      ) : null}
    </div>
  )
}
