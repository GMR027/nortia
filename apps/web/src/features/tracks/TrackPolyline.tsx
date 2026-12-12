import { useTranslation } from 'react-i18next'
import {
  gradePercent,
  normalizeTrackPoints,
  slopeColor,
  slopeLevel,
} from './trackGeometry'
import type { TrackElevationPoint } from './types'

const MAX_SEGMENTS = 500

export function TrackPolyline({
  profile,
}: {
  profile: TrackElevationPoint[]
}) {
  const { t } = useTranslation('tracks')
  const step = Math.max(1, Math.ceil(profile.length / MAX_SEGMENTS))
  const sampled = profile.filter(
    (_, index) => index % step === 0 || index === profile.length - 1,
  )
  const points = normalizeTrackPoints(sampled)
  const segments = points.slice(0, -1).map((point, index) => {
    const next = points[index + 1]
    const grade = gradePercent(sampled[index], sampled[index + 1])
    return {
      x1: point.x,
      y1: point.y,
      x2: next.x,
      y2: next.y,
      level: slopeLevel(grade),
    }
  })
  const hasUnknown = segments.some((segment) => segment.level === 'unknown')

  const first = points[0]
  const last = points[points.length - 1]

  return (
    <div>
      <svg
        data-testid="track-polyline"
        data-segments={segments.length}
        viewBox="0 0 800 360"
        role="img"
        aria-label={t('polylineAria')}
        className="h-auto w-full rounded-xl border border-map-border"
      >
        <defs>
          <pattern
            id="track-map-grid"
            width="48"
            height="48"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 48 0 L 0 0 0 48"
              fill="none"
              stroke="var(--nortia-map-road-border)"
              strokeWidth="1"
              opacity="0.35"
            />
          </pattern>
        </defs>
        <rect width="800" height="360" fill="var(--nortia-map-paper)" />
        <rect width="800" height="360" fill="url(#track-map-grid)" />
        <path
          d="M -20 290 C 140 230 220 310 360 245 S 620 170 820 230"
          fill="none"
          stroke="var(--nortia-map-road-secondary)"
          strokeWidth="42"
        />
        <path
          d="M -20 290 C 140 230 220 310 360 245 S 620 170 820 230"
          fill="none"
          stroke="var(--nortia-map-road-border)"
          strokeWidth="1.5"
          opacity="0.6"
        />
        {segments.map((segment, index) => (
          <line
            key={`${index}-${segment.level}`}
            x1={segment.x1}
            y1={segment.y1}
            x2={segment.x2}
            y2={segment.y2}
            stroke={slopeColor(segment.level)}
            strokeWidth={8}
            strokeLinecap="round"
            strokeDasharray={
              segment.level === 'unknown' ? '8 8' : undefined
            }
            opacity={0.95}
          />
        ))}
        {first ? (
          <>
            <circle
              cx={first.x}
              cy={first.y}
              r={10}
              fill="var(--nortia-color-success)"
              stroke="var(--nortia-color-map-primary)"
              strokeWidth={3}
            />
            <circle
              cx={last.x}
              cy={last.y}
              r={10}
              fill="var(--nortia-color-danger)"
              stroke="var(--nortia-color-map-primary)"
              strokeWidth={3}
            />
          </>
        ) : null}
      </svg>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-map-muted">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-map-border bg-map-primary px-2.5 py-1">
          <span
            aria-hidden="true"
            className="size-2.5 rounded-full"
            style={{ backgroundColor: slopeColor('flat') }}
          />
          {t('slopeFlat')}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-map-border bg-map-primary px-2.5 py-1">
          <span
            aria-hidden="true"
            className="size-2.5 rounded-full"
            style={{ backgroundColor: slopeColor('moderate') }}
          />
          {t('slopeModerate')}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-map-border bg-map-primary px-2.5 py-1">
          <span
            aria-hidden="true"
            className="size-2.5 rounded-full"
            style={{ backgroundColor: slopeColor('steep') }}
          />
          {t('slopeSteep')}
        </span>
        {hasUnknown ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-map-border bg-map-primary px-2.5 py-1">
            <span
              aria-hidden="true"
              className="size-2.5 rounded-full border border-map-muted"
              style={{ backgroundColor: slopeColor('unknown') }}
            />
            {t('slopeUnknown')}
          </span>
        ) : null}
      </div>
    </div>
  )
}
