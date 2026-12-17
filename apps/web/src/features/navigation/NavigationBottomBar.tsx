import {
  BatteryMedium,
  Clock3,
  Flag,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { formatDistance, formatDuration } from '../routing/format'
import { scaleBarFor } from './mapScale'
import type {
  GpsMode,
  NavigationMapView,
  NavigationProgress,
} from './navigation'

type NavigationBottomBarProps = {
  progress: NavigationProgress | null
  language: 'es' | 'en'
  gpsMode: GpsMode
  muted: boolean
  voiceSupported: boolean
  onToggleMuted: () => void
  onEnd: () => void
  view: NavigationMapView
  northUp: boolean
  onToggleNorth: () => void
}

function normalizeBearing(bearing: number): number {
  if (!Number.isFinite(bearing)) return 0
  return ((bearing % 360) + 360) % 360
}

export function NavigationBottomBar({
  progress,
  language,
  gpsMode,
  muted,
  voiceSupported,
  onToggleMuted,
  onEnd,
  view,
  northUp,
  onToggleNorth,
}: NavigationBottomBarProps) {
  const { t } = useTranslation(['navigation', 'legal'])

  const eta = progress
    ? new Intl.DateTimeFormat(language === 'es' ? 'es-MX' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
      }).format(progress.eta)
    : '--:--'
  const distance = formatDistance(progress?.remainingDistance ?? 0)
  const distanceUnit = distance.unit === 'm' ? t('unitM') : t('unitKm')
  const duration = formatDuration(progress?.remainingTime ?? 0)
  const durationText =
    duration.hours > 0
      ? `${duration.hours} ${t('unitHour')}${
          duration.minutes > 0 ? ` ${duration.minutes} ${t('unitMin')}` : ''
        }`
      : `${duration.minutes} ${t('unitMin')}`
  const scale = scaleBarFor(view.zoom, view.latitude)
  const scaleUnit = scale.unit === 'm' ? t('unitM') : t('unitKm')
  const needleRotation = -normalizeBearing(view.bearing)
  const compassLabel = northUp ? t('followHeading') : t('faceNorth')

  return (
    <footer className="shrink-0 border-t border-map-border bg-map-primary-strong/95 px-3 pb-[calc(env(safe-area-inset-bottom)+0.6rem)] pt-2.5 text-map-text shadow-panel backdrop-blur sm:px-4 sm:pt-3 [@media(max-height:540px)]:pb-1 [@media(max-height:540px)]:pt-1.5">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 [@media(max-height:540px)]:flex-nowrap [@media(max-height:540px)]:gap-x-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 sm:gap-x-4 [@media(max-height:540px)]:flex-nowrap [@media(max-height:540px)]:gap-x-3">
          <button
            type="button"
            onClick={onToggleNorth}
            aria-pressed={northUp}
            aria-label={compassLabel}
            title={compassLabel}
            className="relative grid size-12 shrink-0 place-items-center rounded-full border border-map-border bg-map-primary text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus [@media(max-height:540px)]:size-10"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="size-7 transition-transform duration-200 motion-reduce:transition-none"
              style={{ transform: `translateY(-2px) rotate(${needleRotation}deg)` }}
            >
              <path d="M12 2.5 15.5 11.5 12 10Z" fill="#f2c200" />
              <path d="M12 2.5 8.5 11.5 12 10Z" fill="#c99f00" />
              <path d="M12 21.5 8.5 12.5 12 14Z" fill="#8fa3b5" />
              <path d="M12 21.5 15.5 12.5 12 14Z" fill="#5c7186" />
            </svg>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0.5 text-[9px] font-bold leading-none text-map-muted"
            >
              N
            </span>
          </button>

          <div
            role="img"
            aria-label={t('scaleAria', {
              scale: `${scale.value} ${scaleUnit}`,
            })}
            className="flex shrink-0 flex-col items-start gap-1 [@media(max-height:540px)]:hidden"
          >
            <span className="text-[11px] font-semibold leading-none tabular-nums text-map-muted">
              {scale.value} {scaleUnit}
            </span>
            <span
              aria-hidden="true"
              className="block h-2 border-x border-b border-map-muted"
              style={{ width: `${Math.max(24, Math.min(100, scale.widthPx))}px` }}
            />
          </div>

          <div className="flex items-center gap-2.5">
            <Flag
              aria-hidden="true"
              size={20}
              className="shrink-0 text-mercedes-accent"
            />
            <div>
              <p className="text-xs font-medium leading-none text-map-muted">
                {t('remaining')}
              </p>
              <p className="mt-1 text-base font-semibold leading-none tabular-nums sm:text-lg">
                {distance.value} {distanceUnit}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Clock3
              aria-hidden="true"
              size={20}
              className="shrink-0 text-mercedes-accent"
            />
            <div>
              <p className="text-xs font-medium leading-none text-map-muted">
                {t('eta')}
              </p>
              <p className="mt-1 text-base font-semibold leading-none tabular-nums sm:text-lg">
                {eta}
              </p>
              <p className="mt-1 text-[11px] leading-none text-map-muted">
                {durationText}
              </p>
            </div>
          </div>

          {gpsMode === 'low' ? (
            <span className="inline-flex items-center gap-1 text-sm text-map-muted">
              <BatteryMedium aria-hidden="true" size={18} />
              {t('batterySaving')}
            </span>
          ) : null}
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onToggleMuted}
            disabled={!voiceSupported}
            aria-pressed={muted}
            aria-label={muted ? t('unmute') : t('mute')}
            title={
              voiceSupported
                ? muted
                  ? t('unmute')
                  : t('mute')
                : t('voiceUnavailable')
            }
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-map-border px-3 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50 [@media(max-height:540px)]:min-h-10 [@media(max-height:540px)]:px-2.5"
          >
            {muted ? (
              <VolumeX aria-hidden="true" size={20} />
            ) : (
              <Volume2 aria-hidden="true" size={20} />
            )}
            <span className="hidden sm:inline [@media(max-height:540px)]:hidden">
              {muted ? t('unmute') : t('mute')}
            </span>
          </button>

          <button
            type="button"
            onClick={onEnd}
            aria-label={t('end')}
            title={t('end')}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-danger/50 px-3 text-base font-semibold text-danger transition-colors hover:bg-danger/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus [@media(max-height:540px)]:min-h-10 [@media(max-height:540px)]:px-2.5"
          >
            <Square aria-hidden="true" size={18} />
            <span className="hidden sm:inline [@media(max-height:540px)]:hidden">
              {t('end')}
            </span>
          </button>
        </div>
      </div>

      <div className="mx-auto mt-1.5 max-w-5xl text-center sm:mt-2 [@media(max-height:540px)]:mt-1">
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer noopener"
          className="text-xs text-map-muted underline decoration-map-muted/40 underline-offset-2 hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {t('legal:osmCredit')}
        </a>
      </div>
    </footer>
  )
}
