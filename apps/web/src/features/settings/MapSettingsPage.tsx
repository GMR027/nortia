import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { SettingsNav } from '../settings/SettingsNav'
import { FormAlert } from '../auth/FormAlert'
import {
  useMapPreferences,
  type MapStyleName,
} from '../map/MapPreferencesContext'

const primaryButtonClass =
  'min-h-12 rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

const styles: Array<{
  value: MapStyleName
  titleKey: string
  bodyKey: string
  preview: string
}> = [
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
  const { mapStyle, hillshade, updatePreferences } = useMapPreferences()
  const [selectedStyle, setSelectedStyle] = useState<MapStyleName>(mapStyle)
  const [relief, setRelief] = useState(hillshade)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    setSelectedStyle(mapStyle)
    setRelief(hillshade)
  }, [mapStyle, hillshade])

  const handleSave = async () => {
    setError(null)
    setNotice(null)
    setBusy(true)

    try {
      const saved = await updatePreferences({
        mapStyle: selectedStyle,
        hillshade: relief,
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
    <main className="min-h-dvh bg-map-primary px-4 py-6 text-map-text sm:px-6">
      <div className="mx-auto w-full max-w-3xl">
        <Link
          to="/map"
          className="inline-block text-base text-map-muted underline decoration-map-muted/40 underline-offset-4 transition-colors hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {t('auth:backToMap')}
        </Link>

        <header className="mt-4">
          <p className="text-base font-semibold uppercase tracking-[0.18em] text-mercedes-accent">
            Nortia
          </p>
          <h1 className="mt-2 text-title font-semibold leading-tight sm:text-headline">
            {t('settings:mapTitle')}
          </h1>
          <p className="mt-2 text-body leading-relaxed text-map-muted">
            {t('settings:mapSubtitle')}
          </p>
        </header>

        <SettingsNav />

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
              className="mt-5 grid gap-3 sm:grid-cols-3"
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

          <button type="button" className={primaryButtonClass} onClick={() => void handleSave()} disabled={busy}>
            {busy ? t('settings:savingMapPreferences') : t('settings:saveMapPreferences')}
          </button>
        </div>
      </div>
    </main>
  )
}
