import { BatteryWarning, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

type BatteryNoticeProps = {
  onClose: () => void
}

export function BatteryNotice({ onClose }: BatteryNoticeProps) {
  const { t } = useTranslation('navigation')

  return (
    <div
      role="status"
      className="flex w-full max-w-lg items-center gap-3 rounded-xl border border-mercedes-accent/40 bg-map-elevated/95 px-4 py-3 text-map-text shadow-panel"
    >
      <BatteryWarning
        aria-hidden="true"
        size={20}
        className="shrink-0 text-mercedes-accent"
      />
      <p className="min-w-0 flex-1 text-sm leading-snug">
        {t('batteryNotice')}
      </p>
      <button
        type="button"
        onClick={onClose}
        aria-label={t('closeBatteryNotice')}
        title={t('closeBatteryNotice')}
        className="grid size-9 shrink-0 place-items-center rounded-md text-map-muted transition-colors hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <X aria-hidden="true" size={18} />
      </button>
    </div>
  )
}
