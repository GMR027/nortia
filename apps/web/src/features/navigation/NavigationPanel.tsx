import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  LoaderCircle,
  RefreshCw,
  RotateCcw,
  SquareParking,
  Trash2,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { formatDistance } from '../routing/format'
import { FinishFlag } from './FinishFlag'
import { ManeuverIcon } from './ManeuverIcon'
import { ThenManeuver } from './ThenManeuver'
import { maneuverIconName, type NavigationProgress } from './navigation'
import type { LocationErrorCode } from './useNavigationLocation'

export type ArrivalParkingStatus = 'idle' | 'marked' | 'removed' | 'error'

type NavigationPanelProps = {
  progress: NavigationProgress | null
  arrived: boolean
  locationError: LocationErrorCode | null
  onRetryLocation: () => void
  parkingStatus: ArrivalParkingStatus
  parkingDestination: boolean
  canMarkParking: boolean
  onMarkParking: () => void
  onUndoParking: () => void
  onRemoveParking: () => void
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
  parkingStatus,
  parkingDestination,
  canMarkParking,
  onMarkParking,
  onUndoParking,
  onRemoveParking,
}: NavigationPanelProps) {
  const { t, i18n } = useTranslation('navigation')
  const [clock, setClock] = useState(() => formatClock(i18n.language))

  useEffect(() => {
    const update = () => setClock(formatClock(i18n.language))
    update()
    const timer = window.setInterval(update, 30_000)
    return () => window.clearInterval(timer)
  }, [i18n.language])

  if (locationError && !arrived) {
    return (
      <section
        role="alert"
        className="rounded-2xl border border-danger/50 bg-map-elevated/95 p-3 text-map-text shadow-panel [@media(min-width:640px)_and_(min-height:541px)]:p-4"
      >
        <h2 className="text-lg font-semibold leading-tight [@media(min-width:640px)_and_(min-height:541px)]:text-title">
          {t('locationErrorTitle')}
        </h2>
        <p className="mt-1 text-sm leading-snug text-map-muted [@media(min-width:640px)_and_(min-height:541px)]:text-base">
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

  if (!progress && !arrived) {
    return (
      <section
        role="status"
        className="flex items-center gap-2.5 rounded-2xl border border-map-border bg-map-elevated/95 p-2.5 text-map-text shadow-panel [@media(min-width:640px)_and_(min-height:541px)]:gap-3 [@media(min-width:640px)_and_(min-height:541px)]:p-4"
      >
        <LoaderCircle
          aria-hidden="true"
          size={22}
          className="animate-spin text-mercedes-accent"
        />
        <p className="text-sm font-semibold [@media(min-width:640px)_and_(min-height:541px)]:text-base">
          {t('locating')}
        </p>
      </section>
    )
  }

  if (arrived) {
    const atCar = parkingDestination && parkingStatus === 'idle'

    return (
      <section
        role="status"
        data-testid="arrival-card"
        className="rounded-2xl border border-mercedes-accent/60 bg-map-elevated/97 p-3 text-map-text shadow-panel backdrop-blur [@media(min-width:640px)_and_(min-height:541px)]:p-4"
      >
        <div className="flex items-start gap-3 [@media(min-width:640px)_and_(min-height:541px)]:gap-4">
          <div className="grid size-11 shrink-0 place-items-center rounded-full bg-mercedes-accent text-accent-contrast [@media(min-width:640px)_and_(min-height:541px)]:size-16">
            <FinishFlag
              size={34}
              className="size-7 [@media(min-width:640px)_and_(min-height:541px)]:size-9"
            />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold leading-tight [@media(min-width:640px)_and_(min-height:541px)]:text-title">
              {t('arrivedTitle')}
            </h2>
            {atCar ? (
              <>
                <p className="mt-1 text-sm font-semibold leading-snug text-map-text [@media(min-width:640px)_and_(min-height:541px)]:text-base">
                  {t('arrivedAtCarTitle')}
                </p>
                <p className="mt-0.5 text-sm leading-snug text-map-muted [@media(min-width:640px)_and_(min-height:541px)]:text-base">
                  {t('arrivedAtCarBody')}
                </p>
              </>
            ) : (
              <p className="mt-1 text-sm leading-snug text-map-muted [@media(min-width:640px)_and_(min-height:541px)]:text-base">
                {t('arrivedBody')}
              </p>
            )}
          </div>
        </div>

        {parkingStatus !== 'idle' ? (
          <div
            role={parkingStatus === 'error' ? 'alert' : 'status'}
            data-testid="parking-feedback"
            className={`mt-3 flex items-center gap-2 rounded-xl border px-3 py-2 text-sm ${
              parkingStatus === 'error'
                ? 'border-danger/50 bg-danger/10 text-danger'
                : parkingStatus === 'removed'
                  ? 'border-map-border bg-map-primary text-map-text'
                  : 'border-success/40 bg-success/10 text-success'
            }`}
          >
            {parkingStatus === 'marked' ? (
              <CheckCircle2 aria-hidden="true" size={18} className="shrink-0" />
            ) : parkingStatus === 'error' ? (
              <AlertTriangle aria-hidden="true" size={18} className="shrink-0" />
            ) : (
              <Trash2 aria-hidden="true" size={18} className="shrink-0" />
            )}
            <span className="min-w-0 flex-1 leading-snug">
              {parkingStatus === 'marked'
                ? t('parkingMarked')
                : parkingStatus === 'removed'
                  ? t('parkingRemoved')
                  : t('parkingSaveError')}
            </span>
            {parkingStatus !== 'error' ? (
              <button
                type="button"
                onClick={onUndoParking}
                className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold underline decoration-current/40 underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <RotateCcw aria-hidden="true" size={15} />
                {t('undo')}
              </button>
            ) : null}
          </div>
        ) : null}

        {parkingStatus === 'idle' || parkingStatus === 'error' ? (
          <div className="mt-3">
            {atCar ? (
              <button
                type="button"
                onClick={onRemoveParking}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-danger/50 px-3 text-sm font-semibold text-danger transition-colors hover:bg-danger/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <Trash2 aria-hidden="true" size={17} />
                {t('removeParking')}
              </button>
            ) : (
              <button
                type="button"
                onClick={onMarkParking}
                disabled={!canMarkParking}
                title={!canMarkParking ? t('parkingUnavailable') : undefined}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-mercedes-accent px-3 text-sm font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50"
              >
                <SquareParking aria-hidden="true" size={18} />
                {t('markParking')}
              </button>
            )}
          </div>
        ) : null}
      </section>
    )
  }

  if (!progress) return null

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
      <div className="flex items-stretch border-b border-map-border/70 bg-map-primary-strong/80 [@media(max-height:540px)]:hidden">
        <span className="inline-flex shrink-0 items-center gap-1 border-r border-map-border/70 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-map-text [@media(min-width:640px)_and_(min-height:541px)]:gap-1.5 [@media(min-width:640px)_and_(min-height:541px)]:px-3 [@media(min-width:640px)_and_(min-height:541px)]:py-2 [@media(min-width:640px)_and_(min-height:541px)]:text-sm">
          <Clock3
            aria-hidden="true"
            size={12}
            className="text-mercedes-accent [@media(min-width:640px)_and_(min-height:541px)]:size-[15px]"
          />
          {clock}
        </span>
        <p
          title={street}
          className="min-w-0 flex-1 truncate px-2 py-0.5 text-[10px] font-semibold uppercase leading-4 tracking-[0.08em] text-map-text/90 [@media(min-width:640px)_and_(min-height:541px)]:px-3 [@media(min-width:640px)_and_(min-height:541px)]:py-2 [@media(min-width:640px)_and_(min-height:541px)]:text-sm [@media(min-width:640px)_and_(min-height:541px)]:leading-5"
        >
          {street}
        </p>
      </div>

      <div
        role="status"
        aria-live="polite"
        className="flex items-center gap-2 px-2.5 py-1 [@media(min-width:640px)_and_(min-height:541px)]:items-start [@media(min-width:640px)_and_(min-height:541px)]:gap-4 [@media(min-width:640px)_and_(min-height:541px)]:p-4 [@media(max-height:540px)]:gap-1.5 [@media(max-height:540px)]:px-2"
      >
        <div className="grid size-8 shrink-0 place-items-center rounded-full bg-mercedes-accent text-accent-contrast ring-2 ring-mercedes-accent/15 [@media(min-width:640px)_and_(min-height:541px)]:size-16 [@media(min-width:640px)_and_(min-height:541px)]:ring-4">
          <ManeuverIcon
            name={icon}
            size={34}
            className="size-[18px] [@media(min-width:640px)_and_(min-height:541px)]:size-[34px]"
          />
        </div>

        <div className="min-w-0 flex-1">
          <p className="hidden text-[9px] font-semibold uppercase leading-none tracking-[0.14em] text-mercedes-accent [@media(min-width:640px)_and_(min-height:541px)]:block [@media(min-width:640px)_and_(min-height:541px)]:text-xs [@media(min-width:640px)_and_(min-height:541px)]:tracking-[0.16em]">
            {t('nextManeuver')}
          </p>
          <p className="text-base font-semibold leading-tight tabular-nums [@media(min-width:640px)_and_(min-height:541px)]:mt-0.5 [@media(min-width:640px)_and_(min-height:541px)]:text-title [@media(max-height:540px)]:text-sm">
            {t('inDistance', {
              distance: `${distance.value} ${distanceUnit}`,
            })}
          </p>
          <p className="line-clamp-1 text-xs leading-snug [@media(min-width:640px)_and_(min-height:541px)]:mt-1 [@media(min-width:640px)_and_(min-height:541px)]:line-clamp-2 [@media(min-width:640px)_and_(min-height:541px)]:text-base [@media(max-height:540px)]:text-[11px] [@media(max-height:540px)]:leading-tight">
            {instruction}
          </p>
          <ThenManeuver
            maneuver={progress.followingManeuver}
            className="mt-0.5 text-xs leading-snug [@media(min-width:640px)_and_(min-height:541px)]:mt-1.5 [@media(min-width:640px)_and_(min-height:541px)]:text-base [@media(max-height:540px)]:text-[11px] [@media(max-height:540px)]:leading-tight"
          />
        </div>
      </div>
    </section>
  )
}
