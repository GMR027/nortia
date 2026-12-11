import { BatteryMedium, Square, Volume2, VolumeX } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { formatDistance, formatDuration } from '../routing/format'
import type { GpsMode, NavigationProgress } from './navigation'

type NavigationBottomBarProps = {
  progress: NavigationProgress | null
  language: 'es' | 'en'
  gpsMode: GpsMode
  muted: boolean
  voiceSupported: boolean
  onToggleMuted: () => void
  onEnd: () => void
}

export function NavigationBottomBar({
  progress,
  language,
  gpsMode,
  muted,
  voiceSupported,
  onToggleMuted,
  onEnd,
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

  return (
    <footer className="border-t border-map-border bg-map-primary-strong/95 px-4 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-3 text-map-text shadow-panel backdrop-blur">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-5 gap-y-3">
        <div className="flex items-end gap-5">
          <div>
            <p className="text-sm font-medium text-map-muted">{t('eta')}</p>
            <p className="text-xl font-semibold leading-tight">{eta}</p>
            <p className="text-xs text-map-muted">{durationText}</p>
          </div>
          <div>
            <p className="text-sm font-medium text-map-muted">
              {t('remaining')}
            </p>
            <p className="text-xl font-semibold leading-tight">
              {distance.value} {distanceUnit}
            </p>
          </div>
        </div>

        {gpsMode === 'low' ? (
          <span className="inline-flex items-center gap-1 text-sm text-map-muted">
            <BatteryMedium aria-hidden="true" size={18} />
            {t('batterySaving')}
          </span>
        ) : null}

        <div className="ml-auto flex items-center gap-2">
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
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-map-border px-3 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50"
          >
            {muted ? (
              <VolumeX aria-hidden="true" size={20} />
            ) : (
              <Volume2 aria-hidden="true" size={20} />
            )}
            <span className="hidden sm:inline">
              {muted ? t('unmute') : t('mute')}
            </span>
          </button>

          <button
            type="button"
            onClick={onEnd}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-danger/50 px-3 text-base font-semibold text-danger transition-colors hover:bg-danger/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <Square aria-hidden="true" size={18} />
            {t('end')}
          </button>
        </div>
      </div>

      <div className="mx-auto mt-2 max-w-5xl text-center">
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
