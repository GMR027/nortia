import { useEffect, useState } from 'react'
import { markerPresetAsset } from './presets'
import type { MarkerAnchor, MarkerSettings } from './types'

type MarkerVisualProps = {
  settings: MarkerSettings
  imageUrl?: string | null
  bearing?: number | null
  accuracy?: number | null
  night?: boolean
  immersive?: boolean
}

const BASE_SIZE = 58

function transformOrigin(anchor: MarkerAnchor): string {
  if (anchor === 'top') return 'center top'
  if (anchor === 'bottom') return 'center bottom'
  return 'center center'
}

function haloPosition(anchor: MarkerAnchor): { left: string; top: string } {
  if (anchor === 'top') return { left: '50%', top: '0%' }
  if (anchor === 'bottom') return { left: '50%', top: '100%' }
  return { left: '50%', top: '50%' }
}

/**
 * Dibujo reutilizable del marcador. No conoce MapLibre: lo usan tanto el
 * marcador real como la vista previa de los ajustes.
 */
export function MarkerVisual({
  settings,
  imageUrl,
  bearing = null,
  accuracy = null,
  night = false,
  immersive = false,
}: MarkerVisualProps) {
  const [displayBearing, setDisplayBearing] = useState(0)
  const [imageFailed, setImageFailed] = useState(false)
  const size = BASE_SIZE * settings.scale
  const haloSize = Math.min(150, Math.max(32, (accuracy ?? 0) * 2.2))
  const showHalo = accuracy !== null && accuracy > 0
  const customImage =
    settings.preset === 'custom_png' && !imageFailed ? imageUrl : null
  const source = customImage ?? markerPresetAsset(settings.preset)
  const halo = haloPosition(settings.anchor)

  useEffect(() => {
    setImageFailed(false)
  }, [imageUrl, settings.preset])

  useEffect(() => {
    if (!settings.rotation || bearing === null || !Number.isFinite(bearing)) {
      setDisplayBearing(0)
      return
    }

    setDisplayBearing((previous) => {
      const delta = ((bearing - previous + 540) % 360) - 180
      return previous + delta
    })
  }, [bearing, settings.rotation])

  return (
    <div
      data-testid="user-marker"
      data-preset={settings.preset}
      data-anchor={settings.anchor}
      data-scale={settings.scale}
      data-bearing={bearing ?? 0}
      data-rotation={settings.rotation ? displayBearing : 0}
      data-immersive={immersive ? 'true' : 'false'}
      aria-hidden="true"
      className="relative select-none"
      style={{ width: size, height: size }}
    >
      {showHalo ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute rounded-full border border-[#3b82f6]/50 bg-[#3b82f6]/20"
          style={{
            width: haloSize,
            height: haloSize,
            left: halo.left,
            top: halo.top,
            transform: 'translate(-50%, -50%)',
          }}
        />
      ) : null}

      <div
        data-testid="user-marker-rotation"
        className="relative h-full w-full transition-transform duration-200 ease-out motion-reduce:transition-none"
        style={{
          transform: `rotate(${settings.rotation ? displayBearing : 0}deg)`,
          transformOrigin: transformOrigin(settings.anchor),
        }}
      >
        {immersive ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 rounded-full bg-black/45 blur-[3px]"
            style={{
              width: '72%',
              height: '78%',
              transform: 'translate(-50%, -42%)',
            }}
          />
        ) : null}
        <img
          src={source}
          alt=""
          draggable={false}
          onError={() => setImageFailed(true)}
          className="relative h-full w-full object-contain"
          style={{
            filter: immersive
              ? 'drop-shadow(0 6px 8px rgba(0, 0, 0, 0.55)) drop-shadow(0 0 2px rgba(255, 255, 255, 0.55))'
              : night
                ? 'drop-shadow(0 0 4px rgba(255, 255, 255, 0.9)) drop-shadow(0 0 1px rgba(255, 255, 255, 0.95))'
                : 'drop-shadow(0 2px 5px rgba(0, 0, 0, 0.35))',
          }}
        />
      </div>
    </div>
  )
}
