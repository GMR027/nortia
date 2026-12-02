const COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright'

/**
 * Crédito obligatorio de OpenStreetMap. Se dibuja fuera del canvas para que
 * siga visible aunque el mapa cambie de estilo o de proveedor de tiles.
 */
export function Attribution() {
  return (
    <div className="pointer-events-none absolute bottom-0 right-0 z-20 p-2 sm:p-3">
      <a
        href={COPYRIGHT_URL}
        target="_blank"
        rel="noreferrer noopener"
        className="pointer-events-auto inline-block rounded-md border border-white/10 bg-map-ink/90 px-2.5 py-1.5 text-base leading-none text-paper underline decoration-white/40 underline-offset-4 transition-colors hover:decoration-champagne focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-champagne sm:text-sm"
      >
        © OpenStreetMap contributors
      </a>
    </div>
  )
}
