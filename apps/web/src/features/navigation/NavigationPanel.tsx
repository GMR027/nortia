import { LoaderCircle, RefreshCw } from 'lucide-react'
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

export function NavigationPanel({
  progress,
  arrived,
  locationError,
  onRetryLocation,
}: NavigationPanelProps) {
  const { t } = useTranslation('navigation')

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

  return (
    <section
      role="status"
      aria-live="polite"
      className="rounded-2xl border border-map-border bg-map-elevated/95 p-4 text-map-text shadow-panel"
    >
      <div className="flex items-start gap-4">
        <div className="grid size-16 shrink-0 place-items-center rounded-full bg-mercedes-accent text-accent-contrast">
          <ManeuverIcon name={icon} size={34} />
        </div>

        <div className="min-w-0">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-mercedes-accent">
            {t('nextManeuver')}
          </p>
          <p className="mt-0.5 text-title font-semibold leading-tight">
            {t('inDistance', {
              distance: `${distance.value} ${distanceUnit}`,
            })}
          </p>
          <p className="mt-1 text-base leading-snug">{instruction}</p>
          {progress.currentStreet ? (
            <p className="mt-2 text-sm leading-snug text-map-muted">
              {t('currentStreet', { street: progress.currentStreet })}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  )
}
