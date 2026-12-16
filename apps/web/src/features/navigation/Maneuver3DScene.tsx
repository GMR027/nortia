import { useTranslation } from 'react-i18next'
import { locateVehicleOnProjectedPath } from './maneuver3d/capturePlan'
import type { Maneuver3DCapture } from './maneuver3dEngine'

type Maneuver3DSceneProps = {
  capture: Maneuver3DCapture
  label: string
  /** Distancia absoluta recorrida sobre la ruta para ubicar el auto. */
  vehicleDistance?: number | null
}

/**
 * Muestra la lámina 3D estática generada por el motor procedural.
 * La ruta ámbar, la flecha y el entorno ya vienen dibujados en la imagen;
 * por eso no se superpone el trazado SVG azul del motor 2D.
 */
export function Maneuver3DScene({
  capture,
  label,
  vehicleDistance = null,
}: Maneuver3DSceneProps) {
  const { t } = useTranslation('navigation')
  const attribution = t('junction3dAttribution')
  const credit = t('junction3dCredit')
  const vehicle =
    vehicleDistance !== null
      ? locateVehicleOnProjectedPath(capture.routePath, vehicleDistance)
      : null
  const minDim = Math.min(capture.viewWidth, capture.viewHeight)
  const haloRadius = Math.max(16, Math.min(58, minDim * 0.088))
  const carSize = Math.max(12, Math.min(42, minDim * 0.068))

  return (
    <div
      data-testid="maneuver-3d-scene"
      data-renderer="3d"
      className="relative h-full w-full overflow-hidden bg-[#dfeaf2]"
    >
      <img
        src={capture.imageUrl}
        alt={label}
        draggable={false}
        className="block h-full w-full select-none object-cover"
      />
      {vehicle ? (
        <svg
          viewBox={`0 0 ${capture.viewWidth} ${capture.viewHeight}`}
          preserveAspectRatio="none"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
          data-testid="maneuver-3d-vehicle-layer"
        >
          <g
            data-testid="maneuver-3d-vehicle-marker"
            data-vehicle-distance={(vehicleDistance ?? 0).toFixed(2)}
            transform={`translate(${vehicle.x.toFixed(2)} ${vehicle.y.toFixed(2)}) rotate(${vehicle.angle.toFixed(2)})`}
          >
            <circle
              r={haloRadius}
              fill="rgba(255,255,255,0.24)"
              stroke="rgba(88,96,105,0.45)"
              strokeWidth={Math.max(1.2, minDim * 0.0035)}
            />
            <path
              d={`M 0 ${-carSize} L ${carSize * 0.62} ${carSize * 0.72} L 0 ${carSize * 0.36} L ${-carSize * 0.62} ${carSize * 0.72} Z`}
              fill="#e5484d"
              stroke="#ffffff"
              strokeWidth={Math.max(1.3, carSize * 0.12)}
              strokeLinejoin="round"
            />
          </g>
        </svg>
      ) : null}
      <div
        role="note"
        aria-label={attribution}
        title={attribution}
        data-testid="maneuver-3d-badge"
        className="pointer-events-none absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-map-ink/60 px-2 py-0.5 text-[10px] font-semibold text-white shadow-[0_4px_12px_rgba(0,0,0,0.25)] backdrop-blur-sm"
      >
        <span className="font-bold uppercase tracking-[0.16em]">3D</span>
        <span className="text-white/75">{credit}</span>
      </div>
    </div>
  )
}
