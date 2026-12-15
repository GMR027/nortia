import { useTranslation } from 'react-i18next'
import type { Maneuver3DCapture } from './maneuver3dEngine'

type Maneuver3DSceneProps = {
  capture: Maneuver3DCapture
  label: string
}

/**
 * Muestra la lámina 3D estática generada por el motor procedural.
 * La ruta ámbar, la flecha y el entorno ya vienen dibujados en la imagen;
 * por eso no se superpone el trazado SVG azul del motor 2D.
 */
export function Maneuver3DScene({ capture, label }: Maneuver3DSceneProps) {
  const { t } = useTranslation('navigation')
  const attribution = t('junction3dAttribution')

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
      <span
        role="note"
        aria-label={attribution}
        title={attribution}
        data-testid="maneuver-3d-badge"
        className="pointer-events-none absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full border border-white/25 bg-map-ink/60 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.16em] text-white shadow-[0_4px_12px_rgba(0,0,0,0.25)] backdrop-blur-sm"
      >
        3D
      </span>
    </div>
  )
}
