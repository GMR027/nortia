import { Bike, Car, Footprints } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ACTIVE_TRAVEL_MODES, type ActiveTravelMode } from '@nortia/shared'
import { ROUTE_UI_COLORS } from './constants'

const icons = {
  walk: Footprints,
  bike: Bike,
  car: Car,
} as const

const labels = {
  walk: 'modeWalk',
  bike: 'modeBike',
  car: 'modeCar',
} as const

type TravelModeSelectorProps = {
  value: ActiveTravelMode
  onChange: (mode: ActiveTravelMode) => void
}

export function TravelModeSelector({
  value,
  onChange,
}: TravelModeSelectorProps) {
  const { t } = useTranslation('routing')

  return (
    <fieldset>
      <legend className="text-base font-medium text-map-muted">
        {t('modeLabel')}
      </legend>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {ACTIVE_TRAVEL_MODES.map((mode) => {
          const Icon = icons[mode]
          const active = mode === value

          return (
            <button
              key={mode}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(mode)}
              className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-lg border px-2 text-base font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                active
                  ? 'border-transparent'
                  : 'border-map-border bg-map-primary text-map-muted hover:border-mercedes-blue-gray hover:text-map-text'
              }`}
              style={
                active
                  ? {
                      backgroundColor: ROUTE_UI_COLORS[mode],
                      color: mode === 'bike' ? '#07111c' : '#f4f1e8',
                    }
                  : undefined
              }
            >
              <Icon aria-hidden="true" size={20} />
              {t(labels[mode])}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}
