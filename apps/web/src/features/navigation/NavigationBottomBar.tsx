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
    <footer className="relative shrink-0 border-t border-map-border bg-map-primary-strong/95 px-2.5 pb-[calc(var(--nortia-safe-bottom)+0.35rem)] pt-1 text-map-text shadow-panel backdrop-blur [@media(min-width:640px)_and_(min-height:541px)]:px-4 [@media(min-width:640px)_and_(min-height:541px)]:pb-[calc(var(--nortia-safe-bottom)+0.6rem)] [@media(min-width:640px)_and_(min-height:541px)]:pt-3 [@media(max-height:540px)]:pb-1 [@media(max-height:540px)]:pt-1">
      <div className="mx-auto flex max-w-5xl flex-nowrap items-center gap-x-2 gap-y-2 [@media(min-width:640px)_and_(min-height:541px)]:flex-wrap [@media(min-width:640px)_and_(min-height:541px)]:gap-x-4">
        <div className="flex min-w-0 flex-nowrap items-center gap-x-2 gap-y-2 [@media(min-width:640px)_and_(min-height:541px)]:flex-wrap [@media(min-width:640px)_and_(min-height:541px)]:gap-x-4">
          <button
            type="button"
            onClick={onToggleNorth}
            aria-pressed={northUp}
            aria-label={compassLabel}
            title={compassLabel}
            className="relative grid size-10 shrink-0 place-items-center rounded-full border border-map-border bg-map-primary text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus [@media(min-width:640px)_and_(min-height:541px)]:size-12"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="size-6 transition-transform duration-200 motion-reduce:transition-none [@media(min-width:640px)_and_(min-height:541px)]:size-7"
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
            className="hidden shrink-0 flex-col items-start gap-1 [@media(min-width:640px)_and_(min-height:541px)]:flex"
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

          <div className="flex items-center gap-1.5 [@media(min-width:640px)_and_(min-height:541px)]:gap-2.5">
            <Flag
              aria-hidden="true"
              size={20}
              className="size-[18px] shrink-0 text-mercedes-accent [@media(min-width:640px)_and_(min-height:541px)]:size-5"
            />
            <div>
              <p className="sr-only text-xs font-medium leading-none text-map-muted [@media(min-width:640px)_and_(min-height:541px)]:not-sr-only">
                {t('remaining')}
              </p>
              <p className="whitespace-nowrap text-sm font-semibold leading-none tabular-nums [@media(min-width:640px)_and_(min-height:541px)]:mt-1 [@media(min-width:640px)_and_(min-height:541px)]:text-lg">
                {distance.value} {distanceUnit}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 [@media(min-width:640px)_and_(min-height:541px)]:gap-2.5">
            <Clock3
              aria-hidden="true"
              size={20}
              className="size-[18px] shrink-0 text-mercedes-accent [@media(min-width:640px)_and_(min-height:541px)]:size-5"
            />
            <div>
              <p className="sr-only text-xs font-medium leading-none text-map-muted [@media(min-width:640px)_and_(min-height:541px)]:not-sr-only">
                {t('eta')}
              </p>
              <p className="whitespace-nowrap text-sm font-semibold leading-none tabular-nums [@media(min-width:640px)_and_(min-height:541px)]:mt-1 [@media(min-width:640px)_and_(min-height:541px)]:text-lg">
                {eta}
                <span className="ml-1 text-[10px] font-normal text-map-muted max-[439px]:hidden [@media(min-width:640px)_and_(min-height:541px)]:hidden [@media(max-height:540px)]:hidden">
                  · {durationText}
                </span>
              </p>
              <p className="mt-1 hidden text-[11px] leading-none text-map-muted [@media(min-width:640px)_and_(min-height:541px)]:block">
                {durationText}
              </p>
            </div>
          </div>

          {gpsMode === 'low' ? (
            <span className="hidden items-center gap-1 text-sm text-map-muted [@media(min-width:640px)_and_(min-height:541px)]:inline-flex">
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
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-map-border px-2.5 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50 [@media(min-width:640px)_and_(min-height:541px)]:gap-2 [@media(min-width:640px)_and_(min-height:541px)]:px-3 [@media(max-height:540px)]:min-h-10 [@media(max-height:540px)]:px-2.5"
          >
            {muted ? (
              <VolumeX aria-hidden="true" size={20} />
            ) : (
              <Volume2 aria-hidden="true" size={20} />
            )}
            <span className="hidden [@media(min-width:640px)_and_(min-height:541px)]:inline">
              {muted ? t('unmute') : t('mute')}
            </span>
          </button>

          <button
            type="button"
            onClick={onEnd}
            aria-label={t('end')}
            title={t('end')}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-danger/50 px-2.5 text-base font-semibold text-danger transition-colors hover:bg-danger/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus [@media(min-width:640px)_and_(min-height:541px)]:gap-2 [@media(min-width:640px)_and_(min-height:541px)]:px-3 [@media(max-height:540px)]:min-h-10 [@media(max-height:540px)]:px-2.5"
          >
            <Square aria-hidden="true" size={18} />
            <span className="hidden [@media(min-width:640px)_and_(min-height:541px)]:inline">
              {t('end')}
            </span>
          </button>
        </div>
      </div>

      <div className="mx-auto mt-0.5 max-w-5xl text-center [@media(min-width:640px)_and_(min-height:541px)]:mt-2 [@media(max-height:540px)]:absolute [@media(max-height:540px)]:left-1/2 [@media(max-height:540px)]:top-1/2 [@media(max-height:540px)]:mt-0 [@media(max-height:540px)]:w-auto [@media(max-height:540px)]:-translate-x-1/2 [@media(max-height:540px)]:-translate-y-1/2">
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer noopener"
          className="text-[9px] text-map-muted underline decoration-map-muted/40 underline-offset-2 hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus [@media(min-width:640px)_and_(min-height:541px)]:text-xs"
        >
          {t('legal:osmCredit')}
        </a>
      </div>
    </footer>
  )
}
