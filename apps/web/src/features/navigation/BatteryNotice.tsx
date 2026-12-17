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
      className="flex w-full max-w-lg items-center gap-2 rounded-xl border border-mercedes-accent/40 bg-map-elevated/95 px-2.5 py-1 text-map-text shadow-panel [@media(min-width:640px)_and_(min-height:541px)]:gap-3 [@media(min-width:640px)_and_(min-height:541px)]:px-4 [@media(min-width:640px)_and_(min-height:541px)]:py-3"
    >
      <BatteryWarning
        aria-hidden="true"
        size={18}
        className="shrink-0 text-mercedes-accent [@media(min-width:640px)_and_(min-height:541px)]:size-5"
      />
      <p className="min-w-0 flex-1 text-[11px] leading-snug [@media(min-width:640px)_and_(min-height:541px)]:text-sm">
        {t('batteryNotice')}
      </p>
      <button
        type="button"
        onClick={onClose}
        aria-label={t('closeBatteryNotice')}
        title={t('closeBatteryNotice')}
        className="grid size-8 shrink-0 place-items-center rounded-md text-map-muted transition-colors hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus [@media(min-width:640px)_and_(min-height:541px)]:size-9"
      >
        <X aria-hidden="true" size={16} />
      </button>
    </div>
  )
}
