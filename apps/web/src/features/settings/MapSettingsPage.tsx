import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FormAlert } from '../auth/FormAlert'
import { BrandLogo } from '../../components/BrandLogo'
import {
  useMapPreferences,
  type MapStylePreference,
} from '../map/MapPreferencesContext'
import {
  MAP_MARKER_SIZE_MAX,
  MAP_MARKER_SIZE_MIN,
} from '../map/markerSize'
import { useImmersive3D } from '../map/useImmersive3D'
import { createSavedPlaceIcon } from '../places/mapIcons'
import { createPOIIconDataUrl } from '../pois/icons'
import { SettingsToggle } from './SettingsUI'
import { MapColorProfilesSection } from './MapColorProfilesSection'

const SAVED_PREVIEW_ICON = createSavedPlaceIcon('favorite', 72, 'binoculars')
const POI_PREVIEW_ICON = createPOIIconDataUrl('fuel', 64)

const primaryButtonClass =
  'min-h-12 rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

const styles: Array<{
  value: MapStylePreference
  titleKey: string
  bodyKey: string
  preview: string
}> = [
  {
    value: 'auto',
    titleKey: 'mapStyleAuto',
    bodyKey: 'mapStyleAutoBody',
    preview: 'linear-gradient(135deg, #e8e6df 0 42%, #a8c5d4 42% 52%, #0b1a2b 52% 76%, #12364b 76% 86%, #5c7186 86%)',
  },
  {
    value: 'mercedes',
    titleKey: 'mapStyleMercedes',
    bodyKey: 'mapStyleMercedesBody',
    preview: 'linear-gradient(135deg, #e8e6df 0 55%, #a8c5d4 55% 72%, #ffffff 72% 80%, #c8b878 80%)',
  },
  {
    value: 'dark',
    titleKey: 'mapStyleDark',
    bodyKey: 'mapStyleDarkBody',
    preview: 'linear-gradient(135deg, #0b1a2b 0 55%, #12364b 55% 72%, #2b3a49 72% 80%, #5c7186 80%)',
  },
  {
    value: 'satellite',
    titleKey: 'mapStyleSatellite',
    bodyKey: 'mapStyleSatelliteBody',
    preview: 'linear-gradient(135deg, #324b3c 0 40%, #6d7b52 40% 58%, #2b576d 58% 78%, #d7c9a1 78%)',
  },
]

export function MapSettingsPage() {
  const { t } = useTranslation(['settings', 'auth', 'common'])
  const { mapStyle, hillshade, markerSize, updatePreferences } =
    useMapPreferences()
  const {
    available: immersiveAvailable,
    reason: immersiveReason,
    preferred: immersivePreferred,
  } = useImmersive3D()
  const [selectedStyle, setSelectedStyle] =
    useState<MapStylePreference>(mapStyle)
  const [selectedMarkerSize, setSelectedMarkerSize] = useState(markerSize)
  const [relief, setRelief] = useState(hillshade)
  const [immersive3D, setImmersive3D] = useState(immersivePreferred)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    setSelectedStyle(mapStyle)
    setSelectedMarkerSize(markerSize)
    setRelief(hillshade)
    setImmersive3D(immersivePreferred)
  }, [mapStyle, markerSize, hillshade, immersivePreferred])

  const handleSave = async () => {
    setError(null)
    setNotice(null)
    setBusy(true)

    try {
      const saved = await updatePreferences({
        mapStyle: selectedStyle,
        hillshade: relief,
        markerSize: selectedMarkerSize,
        ...(immersiveAvailable
          ? {
              immersive3D,
              ...(immersive3D ? { is3D: true } : {}),
            }
          : {}),
      })
      if (saved) {
        setNotice('settings:mapPreferencesSaved')
      } else {
        setError('settings:mapPreferencesError')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="text-map-text">
      <div className="mx-auto w-full max-w-3xl">

        <header className="mt-4">
          <BrandLogo size={28} />
          <h1 className="mt-2 text-title font-semibold leading-tight sm:text-headline">
            {t('settings:mapTitle')}
          </h1>
          <p className="mt-2 text-body leading-relaxed text-map-muted">
            {t('settings:mapSubtitle')}
          </p>
        </header>

        <div className="mt-6 grid gap-5">
          {error ? <FormAlert message={t(error)} /> : null}
          {notice ? (
            <p
              role="status"
              className="rounded-xl border border-success/40 bg-success/10 px-4 py-3 text-base leading-snug text-success"
            >
              {t(notice)}
            </p>
          ) : null}

          <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
            <h2 className="text-title font-semibold leading-tight">
              {t('settings:mapStyleTitle')}
            </h2>
            <p className="mt-2 text-body leading-relaxed text-map-muted">
              {t('settings:mapStyleBody')}
            </p>

            <div
              className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
              role="group"
              aria-label={t('settings:mapStyleTitle')}
            >
              {styles.map((style) => {
                const selected = selectedStyle === style.value
                return (
                  <button
                    key={style.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setSelectedStyle(style.value)}
                    className={`rounded-xl border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                      selected
                        ? 'border-mercedes-accent bg-map-primary-strong'
                        : 'border-map-border bg-map-primary hover:border-mercedes-blue-gray'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="block h-20 rounded-lg border border-map-border"
                      style={{ background: style.preview }}
                    />
                    <span className="mt-3 flex items-center justify-between gap-2">
                      <span className="text-body font-semibold text-map-text">
                        {t(`settings:${style.titleKey}`)}
                      </span>
                      {selected ? <span aria-hidden="true">✓</span> : null}
                    </span>
                    <span className="mt-1 block text-base leading-snug text-map-muted">
                      {t(`settings:${style.bodyKey}`)}
                    </span>
                  </button>
                )
              })}
            </div>
          </section>

          <MapColorProfilesSection />

          <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
            <h2 className="text-title font-semibold leading-tight">
              {t('settings:mapMarkerSizeTitle')}
            </h2>
            <p className="mt-2 text-body leading-relaxed text-map-muted">
              {t('settings:mapMarkerSizeBody')}
            </p>

            <div className="mt-5 flex items-center gap-4">
              <input
                type="range"
                min={MAP_MARKER_SIZE_MIN}
                max={MAP_MARKER_SIZE_MAX}
                step={0.1}
                value={selectedMarkerSize}
                onChange={(event) =>
                  setSelectedMarkerSize(Number(event.target.value))
                }
                aria-label={t('settings:mapMarkerSizeTitle')}
                aria-valuetext={`${selectedMarkerSize.toFixed(1)}×`}
                className="h-3 w-full flex-1 cursor-pointer accent-mercedes-accent"
              />
              <span
                aria-hidden="true"
                className="min-w-16 shrink-0 text-right text-2xl font-semibold text-mercedes-accent"
              >
                {selectedMarkerSize.toFixed(1)}×
              </span>
            </div>
            <div className="mt-2 flex justify-between text-xs text-map-muted">
              <span>{MAP_MARKER_SIZE_MIN.toFixed(1)}×</span>
              <span>1.0×</span>
              <span>{MAP_MARKER_SIZE_MAX.toFixed(1)}×</span>
            </div>

            <div
              role="img"
              aria-label={t('settings:mapMarkerSizePreviewAria', {
                scale: `${selectedMarkerSize.toFixed(1)}×`,
              })}
              className="mt-4 flex min-h-36 flex-wrap items-center justify-center gap-x-10 gap-y-4 rounded-xl border border-map-border bg-map-paper px-4 py-4"
            >
              <div className="flex flex-col items-center gap-2">
                <img
                  src={SAVED_PREVIEW_ICON}
                  alt=""
                  draggable={false}
                  width={36}
                  height={36}
                  style={{
                    width: 36 * selectedMarkerSize,
                    height: 36 * selectedMarkerSize,
                  }}
                  className="shrink-0 transition-[width,height] duration-150 motion-reduce:transition-none"
                />
                <span className="text-xs font-semibold text-map-label">
                  {t('settings:mapMarkerSizeSaved')}
                </span>
              </div>
              <div className="flex flex-col items-center gap-2">
                <img
                  src={POI_PREVIEW_ICON}
                  alt=""
                  draggable={false}
                  width={30}
                  height={30}
                  style={{
                    width: 32 * 0.95 * selectedMarkerSize,
                    height: 32 * 0.95 * selectedMarkerSize,
                  }}
                  className="shrink-0 transition-[width,height] duration-150 motion-reduce:transition-none"
                />
                <span className="text-xs font-semibold text-map-label">
                  {t('settings:mapMarkerSizeNearby')}
                </span>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
            <label className="flex min-h-12 cursor-pointer items-center justify-between gap-4">
              <span>
                <span className="block text-body font-semibold text-map-text">
                  {t('settings:mapRelief')}
                </span>
                <span className="mt-1 block text-base leading-snug text-map-muted">
                  {t('settings:mapReliefBody')}
                </span>
              </span>
              <input
                type="checkbox"
                checked={relief}
                onChange={(event) => setRelief(event.target.checked)}
                className="size-6 shrink-0 accent-mercedes-accent"
              />
            </label>
            <p className="mt-4 text-base leading-snug text-map-muted">
              {t('settings:map3dNote')}
            </p>
          </section>

          <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
            <h2 className="text-title font-semibold leading-tight">
              {t('settings:mapImmersive3dTitle')}
            </h2>
            <p className="mt-2 text-body leading-relaxed text-map-muted">
              {t('settings:mapImmersive3dBody')}
            </p>

            <div className="mt-4">
              <SettingsToggle
                label={t('settings:mapImmersive3dToggle')}
                description={t('settings:mapImmersive3dToggleBody')}
                checked={immersiveAvailable && immersive3D}
                onChange={(checked) => {
                  setImmersive3D(checked)
                  setNotice(null)
                  setError(null)
                }}
                disabled={!immersiveAvailable}
              />
            </div>

            {immersiveAvailable ? (
              <p className="mt-3 text-base leading-snug text-map-muted">
                {t('settings:mapImmersive3dAvailable')}
              </p>
            ) : (
              <p
                role="status"
                className="mt-3 text-base leading-snug text-mercedes-accent"
              >
                {immersiveReason === 'webgl'
                  ? t('settings:mapImmersive3dNoWebgl')
                  : t('settings:mapImmersive3dLowProfile')}
              </p>
            )}

            <p className="mt-3 text-base leading-snug text-map-muted">
              {t('settings:mapImmersive3dNote')}
            </p>
          </section>

          <button type="button" className={primaryButtonClass} onClick={() => void handleSave()} disabled={busy}>
            {busy ? t('settings:savingMapPreferences') : t('settings:saveMapPreferences')}
          </button>
        </div>
      </div>
    </main>
  )
}
