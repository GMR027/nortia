import { useTranslation } from 'react-i18next'
import { formatDuration } from './format'
import type { RouteCandidate } from './types'

type RouteAlternativesProps = {
  candidates: RouteCandidate[]
  selectedIndex: number
  onSelect: (index: number) => void
}

export function RouteAlternatives({
  candidates,
  selectedIndex,
  onSelect,
}: RouteAlternativesProps) {
  const { t } = useTranslation('routing')

  if (candidates.length <= 1) return null

  return (
    <div>
      <p className="text-base font-medium text-map-muted">
        {t('alternatives')}
      </p>
      <div
        role="tablist"
        aria-label={t('alternativesAria')}
        className="mt-2 grid gap-2"
        style={{
          gridTemplateColumns: `repeat(${candidates.length}, minmax(0, 1fr))`,
        }}
      >
        {candidates.map((candidate, index) => {
          const duration = formatDuration(candidate.trip.summary.time)
          const durationText =
            duration.hours > 0
              ? `${duration.hours} ${t('unitHour')}${
                  duration.minutes > 0
                    ? ` ${duration.minutes} ${t('unitMin')}`
                    : ''
                }`
              : `${duration.minutes} ${t('unitMin')}`
          const active = index === selectedIndex

          return (
            <button
              key={index}
              type="button"
              role="tab"
              id={`route-tab-${index}`}
              aria-selected={active}
              aria-controls="route-summary-panel"
              onClick={() => onSelect(index)}
              className={`min-h-12 rounded-lg border px-2 py-1.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                active
                  ? 'border-mercedes-accent bg-mercedes-accent/10 text-map-text'
                  : 'border-map-border bg-map-primary text-map-muted hover:border-mercedes-blue-gray hover:text-map-text'
              }`}
            >
              <span className="block text-sm font-semibold">
                {t('routeNumber', { number: index + 1 })}
              </span>
              <span className="mt-0.5 block text-sm">{durationText}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
