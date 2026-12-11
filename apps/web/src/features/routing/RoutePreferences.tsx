import { useTranslation } from 'react-i18next'
import type { ActiveTravelMode } from '@nortia/shared'

type RoutePreferencesProps = {
  mode: ActiveTravelMode
  avoidTolls: boolean
  onAvoidTollsChange: (value: boolean) => void
  avoidHighways: boolean
  onAvoidHighwaysChange: (value: boolean) => void
  showKeepOrder: boolean
  keepOrder: boolean
  onKeepOrderChange: (value: boolean) => void
}

function SwitchRow({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-lg px-1 transition-colors hover:bg-map-surface/60">
      <span className="text-base text-map-text">{label}</span>
      <span className="relative inline-flex shrink-0">
        <input
          type="checkbox"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          className="peer sr-only"
        />
        <span className="h-6 w-11 rounded-full bg-map-surface transition-colors peer-checked:bg-mercedes-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-map-muted after:transition-transform peer-checked:after:translate-x-5 peer-checked:after:bg-accent-contrast" />
      </span>
    </label>
  )
}

export function RoutePreferences({
  mode,
  avoidTolls,
  onAvoidTollsChange,
  avoidHighways,
  onAvoidHighwaysChange,
  showKeepOrder,
  keepOrder,
  onKeepOrderChange,
}: RoutePreferencesProps) {
  const { t } = useTranslation('routing')

  return (
    <div className="grid gap-1">
      {mode === 'car' || mode === 'truck' ? (
        <>
          <SwitchRow
            label={t('avoidTolls')}
            checked={avoidTolls}
            onChange={onAvoidTollsChange}
          />
          <SwitchRow
            label={t('avoidHighways')}
            checked={avoidHighways}
            onChange={onAvoidHighwaysChange}
          />
        </>
      ) : null}

      {showKeepOrder ? (
        <div>
          <SwitchRow
            label={t('keepOrder')}
            checked={keepOrder}
            onChange={onKeepOrderChange}
          />
          <p className="px-1 text-sm leading-snug text-map-muted">
            {t('keepOrderHint')}
          </p>
        </div>
      ) : null}
    </div>
  )
}
