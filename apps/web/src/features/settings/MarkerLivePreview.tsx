import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useReducedMotion } from 'framer-motion'
import { MarkerVisual } from '../marker/MarkerVisual'
import type { MarkerAnchor, MarkerSettings } from '../marker/types'
import { useUserPreferences } from './UserPreferencesContext'
import { SettingsSection } from './SettingsUI'

function anchorStyle(anchor: MarkerAnchor): {
  left: string
  top: string
  transform: string
} {
  if (anchor === 'top') {
    return { left: '50%', top: '50%', transform: 'translate(-50%, 0)' }
  }

  if (anchor === 'bottom') {
    return { left: '50%', top: '50%', transform: 'translate(-50%, -100%)' }
  }

  return { left: '50%', top: '50%', transform: 'translate(-50%, -50%)' }
}

/**
 * Mini-mapa Mercedes con el marcador elegido y un rumbo de prueba.
 * En simple: enseña cómo se mueve el icono antes de guardarlo.
 */
export function MarkerLivePreview({
  settings,
  imageUrl,
}: {
  settings: MarkerSettings
  imageUrl: string | null
}) {
  const { t } = useTranslation('settings')
  const { preferences } = useUserPreferences()
  const systemReduceMotion = useReducedMotion()
  const reduceMotion =
    Boolean(systemReduceMotion) || preferences.a11yReduceMotion
  const [bearing, setBearing] = useState(0)

  useEffect(() => {
    if (!settings.rotation || reduceMotion) {
      setBearing(0)
      return
    }

    let current = -30
    let direction = 1
    setBearing(current)

    const timer = window.setInterval(() => {
      current += direction * 15
      if (current >= 30) {
        current = 30
        direction = -1
      } else if (current <= -30) {
        current = -30
        direction = 1
      }
      setBearing(current)
    }, 700)

    return () => window.clearInterval(timer)
  }, [reduceMotion, settings.rotation])

  const displayedBearing = settings.rotation ? bearing : 0

  return (
    <SettingsSection
      title={t('markerPreviewTitle')}
      description={t('markerPreviewNote')}
    >
      <div className="relative min-h-[18rem] overflow-hidden rounded-xl border border-map-border bg-map-paper">
        <div
          aria-hidden="true"
          className="absolute -left-[12%] top-[58%] h-11 w-[125%] -rotate-12 border-y border-map-road-border bg-map-road-secondary"
        />
        <div
          aria-hidden="true"
          className="absolute left-[18%] -top-[12%] h-[125%] w-10 rotate-12 border-x border-map-road-border bg-map-road-secondary"
        />
        <div
          aria-hidden="true"
          className="absolute -left-[10%] top-[64%] h-1.5 w-[120%] -rotate-12 bg-map-route"
        />
        <div
          aria-hidden="true"
          className="absolute left-[11%] top-[12%] size-24 rounded-lg bg-map-water/60"
        />
        <div
          aria-hidden="true"
          className="absolute bottom-[9%] right-[6%] size-20 rounded-lg bg-map-water/40"
        />

        <span className="absolute left-3 top-3 inline-flex items-center gap-2 rounded-full border border-map-border bg-map-primary/90 px-2.5 py-1 text-xs font-semibold text-map-text">
          <span className="size-2 rounded-full bg-mercedes-accent" />
          {t('markerPreviewLive')}
        </span>
        <span className="absolute right-3 top-3 rounded-full border border-map-border bg-map-primary/90 px-2.5 py-1 text-xs font-semibold text-map-text">
          {t('markerPreviewBearing', { bearing: displayedBearing })}
        </span>

        <span
          aria-hidden="true"
          className="absolute left-1/2 top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-map-primary-strong bg-mercedes-accent"
        />
        <span
          aria-hidden="true"
          className="absolute left-1/2 top-1/2 size-12 -translate-x-1/2 -translate-y-1/2 rounded-full border border-mercedes-accent/60"
        />

        <div
          className="absolute"
          style={anchorStyle(settings.anchor)}
          data-testid="marker-preview"
        >
          <MarkerVisual
            settings={settings}
            imageUrl={imageUrl}
            bearing={settings.rotation ? bearing : null}
            night={false}
          />
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-map-muted">
        <span>{t('markerPreviewAnchor')}</span>
        <span className="font-semibold text-map-text">
          {settings.rotation
            ? t('markerPreviewRotation')
            : t('markerPreviewRotationOff')}
        </span>
      </div>

      {reduceMotion ? (
        <p className="mt-2 text-sm leading-snug text-map-muted">
          {t('markerPreviewReduced')}
        </p>
      ) : null}
    </SettingsSection>
  )
}
