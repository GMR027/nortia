import { useTranslation } from 'react-i18next'

type RouteProgressBarProps = {
  progress: number
}

export function RouteProgressBar({ progress }: RouteProgressBarProps) {
  const { t } = useTranslation('navigation')
  const value = Math.round(Math.min(1, Math.max(0, progress)) * 100)

  return (
    <div
      role="progressbar"
      aria-label={t('progressAria')}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      className="h-1 w-full bg-transparent"
    >
      <div
        className="h-full rounded-r-full bg-mercedes-accent shadow-[0_0_8px_rgba(242,194,0,.65)] transition-[width] duration-500 motion-reduce:transition-none"
        style={{ width: `${value}%` }}
      />
    </div>
  )
}
