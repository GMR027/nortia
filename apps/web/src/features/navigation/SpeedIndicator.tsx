import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { isOverLimit } from './speedLimit'
import type { NavigationPosition } from './useNavigationLocation'

/** Sin lecturas nuevas del GPS la velocidad deja de ser cierta. */
const STALE_AFTER_MS = 8_000

type SpeedIndicatorProps = {
  position: NavigationPosition | null
  limit: number | null
}

/** Velocidad actual y, si se conoce, el límite de la vía. */
export function SpeedIndicator({ position, limit }: SpeedIndicatorProps) {
  const { t } = useTranslation('navigation')
  const [stalePosition, setStalePosition] =
    useState<NavigationPosition | null>(null)

  useEffect(() => {
    if (!position) return
    const timer = window.setTimeout(
      () => setStalePosition(position),
      STALE_AFTER_MS,
    )
    return () => window.clearTimeout(timer)
  }, [position])

  const metersPerSecond =
    position && position !== stalePosition ? position.speed : null
  const speed =
    metersPerSecond === null ? null : Math.max(0, Math.round(metersPerSecond * 3.6))
  if (speed === null && limit === null) return null

  const over = speed !== null && isOverLimit(speed, limit)
  const label = [
    speed === null ? t('speedUnknownAria') : t('speedAria', { speed }),
    ...(limit === null ? [] : [t('speedLimitAria', { limit })]),
    ...(over ? [t('speedOverAria')] : []),
  ].join('. ')

  return (
    <div
      role="img"
      aria-label={label}
      data-testid="speed-indicator"
      data-over={over ? 'true' : 'false'}
      className={`flex w-14 flex-col items-center gap-1 rounded-2xl border p-1 shadow-panel transition-colors ${
        over
          ? 'border-white/70 bg-[#b3261e] text-white'
          : 'border-map-border bg-map-primary-strong/95 text-map-text'
      }`}
    >
      {limit !== null ? (
        <span
          data-testid="speed-limit"
          className="grid size-11 place-items-center rounded-full border-4 border-[#d32f2f] bg-white text-base font-bold leading-none tabular-nums text-[#101820] ring-1 ring-white"
        >
          {limit}
        </span>
      ) : null}
      <span className="flex flex-col items-center py-0.5">
        <span
          data-testid="speed-value"
          className="text-xl font-bold leading-none tabular-nums"
        >
          {speed ?? '–'}
        </span>
        <span className="mt-0.5 text-[10px] font-semibold leading-none">
          {t('speedUnit')}
        </span>
      </span>
    </div>
  )
}
