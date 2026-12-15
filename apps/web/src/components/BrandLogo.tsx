type BrandLogoProps = {
  size?: number
  showName?: boolean
  className?: string
}

/**
 * Marca de Nortia: logotipo oficial (monograma N, ruta luminosa y wordmark)
 * acompañado del nombre visible para encabezados y pantallas de acceso.
 */
export function BrandLogo({
  size = 36,
  showName = true,
  className = '',
}: BrandLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <img
        src="/icons/icon-192.png"
        alt={showName ? '' : 'Nortia'}
        width={size}
        height={size}
        className="shrink-0 rounded-[22%] shadow-sm"
      />
      {showName ? (
        <span className="text-base font-semibold uppercase tracking-[0.18em] text-mercedes-accent">
          Nortia
        </span>
      ) : null}
    </span>
  )
}
