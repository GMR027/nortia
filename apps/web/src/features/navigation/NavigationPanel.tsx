import { useEffect, useState } from 'react'
import { Clock3, LoaderCircle, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { formatDistance } from '../routing/format'
import { ManeuverIcon } from './ManeuverIcon'
import { maneuverIconName, type NavigationProgress } from './navigation'
import type { LocationErrorCode } from './useNavigationLocation'

type NavigationPanelProps = {
  progress: NavigationProgress | null
  arrived: boolean
  locationError: LocationErrorCode | null
  onRetryLocation: () => void
}

const LOCATION_ERROR_KEYS: Record<LocationErrorCode, string> = {
  denied: 'locationDenied',
  unavailable: 'locationUnavailable',
  timeout: 'locationTimeout',
  unsupported: 'locationUnsupported',
  consent: 'locationConsent',
}

function formatClock(language: string): string {
  const locale = language.startsWith('en') ? 'en-US' : 'es-MX'
  return new Intl.DateTimeFormat(locale, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date())
}

export function NavigationPanel({
  progress,
  arrived,
  locationError,
  onRetryLocation,
}: NavigationPanelProps) {
  const { t, i18n } = useTranslation('navigation')
  const [clock, setClock] = useState(() => formatClock(i18n.language))

  useEffect(() => {
    const update = () => setClock(formatClock(i18n.language))
    update()
    const timer = window.setInterval(update, 30_000)
    return () => window.clearInterval(timer)
  }, [i18n.language])

  if (locationError) {
    return (
      <section
        role="alert"
        className="rounded-2xl border border-danger/50 bg-map-elevated/95 p-4 text-map-text shadow-panel"
      >
        <h2 className="text-title font-semibold leading-tight">
          {t('locationErrorTitle')}
        </h2>
        <p className="mt-1 text-base leading-snug text-map-muted">
          {t(LOCATION_ERROR_KEYS[locationError])}
        </p>
        <button
          type="button"
          onClick={onRetryLocation}
          className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-lg border border-map-border px-3 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <RefreshCw aria-hidden="true" size={18} />
          {t('retryLocation')}
        </button>
      </section>
    )
  }

  if (!progress) {
    return (
      <section
        role="status"
        className="flex items-center gap-3 rounded-2xl border border-map-border bg-map-elevated/95 p-4 text-map-text shadow-panel"
      >
        <LoaderCircle
          aria-hidden="true"
          size={24}
          className="animate-spin text-mercedes-accent"
        />
        <p className="text-base font-semibold">{t('locating')}</p>
      </section>
    )
  }

  if (arrived) {
    return (
      <section
        role="status"
        className="flex items-center gap-4 rounded-2xl border border-mercedes-accent/50 bg-map-elevated/95 p-4 text-map-text shadow-panel"
      >
        <div className="grid size-16 shrink-0 place-items-center rounded-full bg-mercedes-accent text-accent-contrast">
          <ManeuverIcon name="destination" size={34} />
        </div>
        <div>
          <h2 className="text-title font-semibold leading-tight">
            {t('arrivedTitle')}
          </h2>
          <p className="mt-1 text-base leading-snug text-map-muted">
            {t('arrivedBody')}
          </p>
        </div>
      </section>
    )
  }

  const next = progress.nextManeuver
  const distance = formatDistance(progress.distanceToNext)
  const distanceUnit = distance.unit === 'm' ? t('unitM') : t('unitKm')
  const instruction = next?.instruction || t('continueStraight')
  const icon = maneuverIconName(next?.type ?? 0)
  const street =
    progress.currentStreet?.trim() ||
    next?.streetName?.trim() ||
    t('streetUnknown')

  return (
    <section className="overflow-hidden rounded-2xl border border-map-border bg-map-elevated/95 text-map-text shadow-panel backdrop-blur">
      <div className="flex items-stretch border-b border-map-border/70 bg-map-primary-strong/80">
        <span className="inline-flex shrink-0 items-center gap-1.5 border-r border-map-border/70 px-3 py-2 text-sm font-semibold tabular-nums text-map-text">
          <Clock3
            aria-hidden="true"
            size={15}
            className="text-mercedes-accent"
          />
          {clock}
        </span>
        <p
          title={street}
          className="min-w-0 flex-1 truncate px-3 py-2 text-sm font-semibold uppercase leading-5 tracking-[0.08em] text-map-text/90"
        >
          {street}
        </p>
      </div>

      <div
        role="status"
        aria-live="polite"
        className="flex items-start gap-4 p-4"
      >
        <div className="grid size-16 shrink-0 place-items-center rounded-full bg-mercedes-accent text-accent-contrast ring-4 ring-mercedes-accent/15">
          <ManeuverIcon name={icon} size={34} />
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-mercedes-accent">
            {t('nextManeuver')}
          </p>
          <p className="mt-0.5 text-title font-semibold leading-tight tabular-nums">
            {t('inDistance', {
              distance: `${distance.value} ${distanceUnit}`,
            })}
          </p>
          <p className="mt-1 text-base leading-snug">{instruction}</p>
        </div>
      </div>
    </section>
  )
}
