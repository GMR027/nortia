import { useTranslation } from 'react-i18next'
import { LaneArrow } from './LaneArrow'
import { laneGuidance, type LaneState, type NavigationLaneList } from './junctionView'

const LANE_CLASS: Record<LaneState, string> = {
  recommended:
    'border-mercedes-accent bg-mercedes-accent text-accent-contrast shadow-[0_4px_14px_rgba(242,194,0,.3)]',
  possible: 'border-white/45 bg-white/10 text-white',
  invalid: 'border-white/10 bg-transparent text-white/35',
}

const STATE_KEY = {
  recommended: 'junctionLaneRecommended',
  possible: 'junctionLanePossible',
  invalid: 'junctionLaneInvalid',
} as const

/** Carriles reales de la vía, de izquierda a derecha, con el que conviene. */
export function LaneStrip({
  lanes,
  maneuverType,
}: {
  lanes: NavigationLaneList
  maneuverType: number
}) {
  const { t } = useTranslation('navigation')
  const items = laneGuidance(lanes, maneuverType)

  return (
    <ul
      data-testid="junction-lanes"
      aria-label={t('junctionLanesAria')}
      className="mx-auto flex w-full max-w-md shrink-0 items-stretch justify-center gap-1 rounded-xl p-1"
    >
      {items.map((lane, index) => (
        <li
          key={index}
          data-lane-state={lane.state}
          aria-label={t('junctionLaneItem', {
            number: index + 1,
            total: items.length,
            state: t(STATE_KEY[lane.state]),
          })}
          className={`grid h-9 min-w-0 max-w-16 flex-1 place-items-center rounded-lg border sm:h-10 ${LANE_CLASS[lane.state]}`}
        >
          <svg viewBox="0 0 40 40" aria-hidden="true" className="h-7 w-7 sm:h-8 sm:w-8">
            {lane.others.map((direction) => (
              <LaneArrow
                key={direction}
                direction={direction}
                color="currentColor"
                opacity={0.32}
              />
            ))}
            <LaneArrow direction={lane.main} color="currentColor" />
          </svg>
        </li>
      ))}
    </ul>
  )
}
