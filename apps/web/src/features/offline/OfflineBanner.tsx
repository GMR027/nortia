import { WifiOff } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useOfflineMap } from './OfflineMapContext'

type OfflineBannerProps = {
  inline?: boolean
  className?: string
}

export function OfflineBanner({ inline = false, className = '' }: OfflineBannerProps) {
  const { t } = useTranslation('map')
  const { online, readyRegions } = useOfflineMap()

  if (online) return null

  const hasMap = readyRegions.length > 0

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex items-start gap-3 rounded-xl border border-warning/40 px-3 py-2 text-map-text ${
        inline
          ? 'mt-3 bg-warning/10'
          : 'bg-map-elevated/95 shadow-panel backdrop-blur'
      } ${className}`}
    >
      <WifiOff
        aria-hidden="true"
        size={20}
        className="mt-0.5 shrink-0 text-warning"
      />
      <div className="min-w-0 flex-1">
        <p className="text-base font-semibold leading-snug">
          {hasMap ? t('offlineBanner') : t('offlineBannerNoRegions')}
        </p>
        <p className="mt-0.5 text-sm leading-snug text-map-muted">
          {hasMap ? t('offlineBannerBody') : t('offlineBannerHelp')}
        </p>
      </div>
      <Link
        to="/settings/offline"
        className="inline-flex min-h-11 shrink-0 items-center rounded-lg px-2 text-sm font-semibold text-mercedes-accent underline decoration-mercedes-accent/40 underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        {hasMap ? t('offlineBannerManage') : t('offlineBannerAction')}
      </Link>
    </div>
  )
}
