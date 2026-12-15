import { BatteryCharging, Bike, Car, Footprints, Truck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ACTIVE_TRAVEL_MODES, type ActiveTravelMode } from '@nortia/shared'
import { LIGHT_ROUTE_MODES, ROUTE_UI_COLORS } from './constants'

const icons = {
  walk: Footprints,
  bike: Bike,
  car: Car,
  truck: Truck,
  ebike: BatteryCharging,
} as const

const labels = {
  walk: 'modeWalk',
  bike: 'modeBike',
  car: 'modeCar',
  truck: 'modeTruck',
  ebike: 'modeEbike',
} as const

type TravelModeSelectorProps = {
  value: ActiveTravelMode
  onChange: (mode: ActiveTravelMode) => void
  legend?: string
}

export function TravelModeSelector({
  value,
  onChange,
  legend,
}: TravelModeSelectorProps) {
  const { t } = useTranslation('routing')

  return (
    <fieldset>
      <legend className="text-base font-medium text-map-muted">
        {legend ?? t('modeLabel')}
      </legend>
      <div className="mt-2 grid grid-cols-5 gap-1.5">
        {ACTIVE_TRAVEL_MODES.map((mode) => {
          const Icon = icons[mode]
          const active = mode === value

          return (
            <button
              key={mode}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(mode)}
              className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg border px-1 text-xs font-semibold leading-tight transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                active
                  ? 'border-transparent'
                  : 'border-map-border bg-map-primary text-map-muted hover:border-mercedes-blue-gray hover:text-map-text'
              }`}
              style={
                active
                  ? {
                      backgroundColor: ROUTE_UI_COLORS[mode],
                      color: LIGHT_ROUTE_MODES.has(mode)
                        ? '#07111c'
                        : '#f4f1e8',
                    }
                  : undefined
              }
            >
              <Icon aria-hidden="true" size={18} />
              {t(labels[mode])}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}
