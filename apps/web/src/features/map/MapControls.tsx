import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { usePOI } from '../pois/POIContext'
import { useMap } from './MapContext'
import { useImmersive3D } from './useImmersive3D'
import { useMapPreferences, type MapStyleName } from './MapPreferencesContext'
import { CreditsDialog } from './CreditsDialog'

const controlButtonClass =
  'grid min-h-12 min-w-12 place-items-center rounded-xl border border-map-border bg-map-primary-strong/95 px-2 text-base font-semibold text-map-text shadow-panel backdrop-blur transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50'

export function MapControls({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation(['map', 'legal'])
  const { map } = useMap()
  const { selectedPOI } = usePOI()
  const { mapStyle, is3D, updatePreferences } = useMapPreferences()
  const { enabled: immersive3D } = useImmersive3D()
  const [bearing, setBearing] = useState(0)
  const [creditsOpen, setCreditsOpen] = useState(false)

  useEffect(() => {
    if (!map) return

    const update = () => setBearing(map.getBearing())
    update()
    map.on('rotate', update)
    return () => {
      map.off('rotate', update)
    }
  }, [map])

  const styleOptions: Array<{ value: MapStyleName; label: string }> = [
    { value: 'mercedes', label: t('map:styleMercedes') },
    { value: 'dark', label: t('map:styleDark') },
    { value: 'satellite', label: t('map:styleSatellite') },
  ]

  return (
    <>
      <div
        className={`absolute right-3 z-30 flex-col gap-2 sm:top-1/2 sm:-translate-y-1/2 ${
          compact ? 'top-20' : 'top-[24.5rem]'
        } ${selectedPOI ? 'hidden sm:flex' : 'flex'}`}
      >
        <button
          type="button"
          className={`${controlButtonClass} text-[0.65rem] leading-none`}
          aria-label={t('map:resetNorth')}
          title={t('map:resetNorth')}
          onClick={() =>
            map?.easeTo({
              bearing: 0,
              pitch: is3D ? (immersive3D ? 58 : 55) : 0,
            })
          }
          disabled={!map}
        >
          <span
            aria-hidden="true"
            className="text-lg leading-none text-mercedes-accent"
            style={{ transform: `rotate(${-bearing}deg)` }}
          >
            ↑
          </span>
          <span className="mt-0.5">N</span>
        </button>

        <div
          className="overflow-hidden rounded-xl border border-map-border bg-map-primary-strong/95 shadow-panel backdrop-blur"
          role="group"
          aria-label={t('map:zoomControls')}
        >
          <button
            type="button"
            className={`${controlButtonClass} rounded-none border-0 border-b border-map-border`}
            aria-label={t('map:zoomIn')}
            title={t('map:zoomIn')}
            onClick={() => map?.zoomIn()}
            disabled={!map}
          >
            +
          </button>
          <button
            type="button"
            className={`${controlButtonClass} rounded-none border-0`}
            aria-label={t('map:zoomOut')}
            title={t('map:zoomOut')}
            onClick={() => map?.zoomOut()}
            disabled={!map}
          >
            −
          </button>
        </div>

        <button
          type="button"
          className={controlButtonClass}
          onClick={() => void updatePreferences({ is3D: !is3D })}
          aria-pressed={is3D}
          aria-label={is3D ? t('map:view2d') : t('map:view3d')}
          title={is3D ? t('map:view2d') : t('map:view3d')}
          disabled={!map}
        >
          <span aria-hidden="true" className="text-base leading-none">
            {is3D ? '2D' : '3D'}
          </span>
          <span className="sr-only">{is3D ? t('map:view2d') : t('map:view3d')}</span>
        </button>
      </div>

      <label className="absolute bottom-20 left-3 z-30 flex min-h-12 items-center rounded-xl border border-map-border bg-map-primary-strong/95 px-2 shadow-panel backdrop-blur">
        <span className="sr-only">{t('map:styleLabel')}</span>
        <select
          value={mapStyle}
          onChange={(event) =>
            void updatePreferences({ mapStyle: event.target.value as MapStyleName })
          }
          className="min-h-11 bg-transparent px-1 text-base font-semibold text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          aria-label={t('map:styleLabel')}
        >
          {styleOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>

      <button
        type="button"
        className="absolute bottom-20 right-3 z-30 inline-flex min-h-11 items-center gap-2 rounded-full border border-map-border bg-map-primary-strong/95 px-3 text-base font-semibold text-map-text shadow-panel backdrop-blur transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        onClick={() => setCreditsOpen(true)}
        aria-label={t('legal:creditsTitle')}
      >
        <span
          aria-hidden="true"
          className="grid size-6 place-items-center rounded-full border border-mercedes-accent text-sm font-bold text-mercedes-accent"
        >
          i
        </span>
        <span>{t('map:credits')}</span>
      </button>

      {creditsOpen ? <CreditsDialog onClose={() => setCreditsOpen(false)} /> : null}
    </>
  )
}
