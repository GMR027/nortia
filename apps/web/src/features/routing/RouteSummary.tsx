import { useTranslation } from 'react-i18next'
import type { ActiveTravelMode } from '@nortia/shared'
import { ROUTE_UI_COLORS } from './constants'
import { formatDistance, formatDuration } from './format'
import type { RouteCandidate } from './types'

type RouteSummaryProps = {
  candidate: RouteCandidate
  mode: ActiveTravelMode
  optimized: boolean
}

export function RouteSummary({
  candidate,
  mode,
  optimized,
}: RouteSummaryProps) {
  const { t } = useTranslation('routing')
  // Valhalla devuelve las distancias en kilómetros; la UI trabaja en metros.
  const distance = formatDistance(candidate.trip.summary.length * 1000)
  const duration = formatDuration(candidate.trip.summary.time)
  const durationText =
    duration.hours > 0
      ? `${duration.hours} ${t('unitHour')}${
          duration.minutes > 0
            ? ` ${duration.minutes} ${t('unitMin')}`
            : ''
        }`
      : `${duration.minutes} ${t('unitMin')}`

  return (
    <section
      aria-label={t('summaryAria')}
      className="rounded-xl border border-l-4 border-map-border bg-map-primary p-4"
      style={{ borderLeftColor: ROUTE_UI_COLORS[mode] }}
    >
      <div className="flex items-end justify-between gap-3">
        <p className="text-title font-semibold leading-none text-map-text">
          {durationText}
        </p>
        {optimized ? (
          <span className="rounded-full border border-mercedes-accent/50 bg-mercedes-accent/10 px-2 py-0.5 text-sm font-semibold text-mercedes-accent">
            {t('optimized')}
          </span>
        ) : null}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-base text-map-muted">
        <span>
          {distance.value} {t(distance.unit === 'm' ? 'unitM' : 'unitKm')}
        </span>
        {(mode === 'walk' || mode === 'bike' || mode === 'ebike') &&
        candidate.ascent !== null ? (
          <span>{t('ascentValue', { value: candidate.ascent })}</span>
        ) : null}
      </div>

      <p className="mt-2 text-sm leading-snug text-map-muted">
        {t('estimatedNoTraffic')}
      </p>
    </section>
  )
}
