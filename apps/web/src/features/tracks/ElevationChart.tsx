import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { TrackElevationPoint } from './types'

export default function ElevationChart({
  profile,
}: {
  profile: TrackElevationPoint[]
}) {
  const { t } = useTranslation('tracks')
  const data = useMemo(
    () =>
      profile
        .filter(
          (point): point is TrackElevationPoint & { ele: number } =>
            point.ele !== null && Number.isFinite(point.ele),
        )
        .map((point) => ({
          distance: point.d / 1000,
          elevation: Math.round(point.ele * 10) / 10,
        })),
    [profile],
  )

  if (data.length < 2) {
    return (
      <p className="rounded-xl border border-map-border bg-map-primary px-4 py-6 text-center text-base text-map-muted">
        {t('elevationNoData')}
      </p>
    )
  }

  const elevations = data.map((point) => point.elevation)
  const min = Math.floor(Math.min(...elevations) - 10)
  const max = Math.ceil(Math.max(...elevations) + 10)

  return (
    <div className="h-64 w-full" data-testid="elevation-chart">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data}
          margin={{ top: 8, right: 12, bottom: 4, left: -8 }}
        >
          <defs>
            <linearGradient id="track-elevation-fill" x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor="var(--nortia-color-mercedes-accent)"
                stopOpacity={0.4}
              />
              <stop
                offset="100%"
                stopColor="var(--nortia-color-mercedes-accent)"
                stopOpacity={0.02}
              />
            </linearGradient>
          </defs>
          <CartesianGrid
            stroke="var(--nortia-color-map-border)"
            strokeOpacity={0.35}
            vertical={false}
          />
          <XAxis
            dataKey="distance"
            type="number"
            domain={['dataMin', 'dataMax']}
            tickFormatter={(value: number) => `${value.toFixed(1)} km`}
            stroke="var(--nortia-color-map-muted)"
            tick={{ fill: 'var(--nortia-color-map-muted)', fontSize: 12 }}
            tickLine={false}
          />
          <YAxis
            domain={[min, max]}
            tickFormatter={(value: number) => `${value} m`}
            stroke="var(--nortia-color-map-muted)"
            tick={{ fill: 'var(--nortia-color-map-muted)', fontSize: 12 }}
            tickLine={false}
            width={54}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: 'var(--nortia-color-map-elevated)',
              border: '1px solid var(--nortia-color-map-border)',
              borderRadius: 8,
              color: 'var(--nortia-color-map-text)',
            }}
            labelStyle={{ color: 'var(--nortia-color-map-muted)' }}
            formatter={(value) => [`${Number(value)} m`, t('elevation')]}
            labelFormatter={(value) =>
              `${Number(value).toFixed(2)} km`
            }
          />
          <Area
            type="monotone"
            dataKey="elevation"
            stroke="var(--nortia-color-mercedes-accent)"
            strokeWidth={2.5}
            fill="url(#track-elevation-fill)"
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
