import { useTranslation } from 'react-i18next'
import { ManeuverIcon } from './ManeuverIcon'
import { maneuverIconName, type NavigationManeuver } from './navigation'

type ThenManeuverProps = {
  maneuver: NavigationManeuver | null | undefined
  className?: string
}

/** Maniobra que llega justo después de la próxima: “Luego ↰ Calle 5”. */
export function ThenManeuver({ maneuver, className = '' }: ThenManeuverProps) {
  const { t } = useTranslation('navigation')
  if (!maneuver) return null

  const text = maneuver.streetName?.trim() || maneuver.instruction
  return (
    <p
      data-testid="then-maneuver"
      className={`flex min-w-0 items-center gap-1.5 font-semibold ${className}`}
    >
      <span className="shrink-0 text-map-muted">{t('then')}</span>
      <ManeuverIcon
        name={maneuverIconName(maneuver.type)}
        size={16}
        className="shrink-0 text-mercedes-accent"
      />
      {/* El icono no se lee; la instrucción completa sí. */}
      <span className="sr-only">{maneuver.instruction}</span>
      <span aria-hidden="true" className="truncate">
        {text}
      </span>
    </p>
  )
}
