type ManeuverProgressBarProps = {
  fraction: number
  label: string
  reduceMotion: boolean
}

/**
 * Barra vertical de aproximación al estilo Mercedes, con acabado actual:
 * riel translúcido y relleno azul que se vacía desde abajo hacia arriba.
 */
export function ManeuverProgressBar({
  fraction,
  label,
  reduceMotion,
}: ManeuverProgressBarProps) {
  const clamped = Math.min(1, Math.max(0, fraction))
  const fillHeight =
    clamped <= 0 ? '0%' : `calc(${(clamped * 100).toFixed(2)}% - 4px)`

  return (
    <div
      data-testid="junction-progress-bar"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped * 100)}
      className="pointer-events-none absolute right-2.5 top-1/2 z-10 h-[58%] max-h-[17rem] min-h-[6.5rem] w-[14px] -translate-y-1/2 sm:right-3.5 sm:w-[16px]"
    >
      <div className="absolute inset-0 rounded-full border border-white/80 bg-map-primary-strong/20 shadow-[0_6px_18px_rgba(0,0,0,0.22),inset_0_1px_1px_rgba(255,255,255,0.35)] backdrop-blur-[2px]" />
      <div
        data-testid="junction-progress-fill"
        data-progress={clamped.toFixed(3)}
        className="absolute left-[2px] right-[2px] top-[2px] overflow-hidden rounded-full bg-gradient-to-b from-[#5da0ff] via-[#2f6ee8] to-[#1d4ed8] shadow-[0_0_12px_rgba(47,110,232,0.45)]"
        style={{
          height: fillHeight,
          transition: reduceMotion ? undefined : 'height 480ms linear',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[3px] rounded-full bg-gradient-to-r from-white/45 via-transparent to-black/10 mix-blend-soft-light"
      />
    </div>
  )
}
