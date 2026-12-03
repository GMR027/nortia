import { useTranslation } from 'react-i18next'
import { useMapPreferences } from '../features/map/MapPreferencesContext'

const COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright'
const SATELLITE_URL = 'https://s2maps.eu/'

/**
 * Crédito obligatorio de OpenStreetMap. Se dibuja fuera del canvas para que
 * siga visible aunque el mapa cambie de estilo o de proveedor de tiles.
 */
export function Attribution() {
  const { t } = useTranslation('legal')
  const { mapStyle } = useMapPreferences()

  return (
    <div className="pointer-events-none absolute bottom-0 right-0 z-20 flex flex-col items-end gap-1 p-2 sm:p-3">
      <a
        href={COPYRIGHT_URL}
        target="_blank"
        rel="noreferrer noopener"
        title={t('osmCreditLabel')}
        className="pointer-events-auto inline-block rounded-md border border-map-border bg-map-primary-strong/90 px-2.5 py-1.5 text-base leading-none text-map-text underline decoration-map-muted/40 underline-offset-4 transition-colors hover:decoration-mercedes-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:text-sm"
      >
        {t('osmCredit')}
      </a>

      {mapStyle === 'satellite' ? (
        <a
          href={SATELLITE_URL}
          target="_blank"
          rel="noreferrer noopener"
          className="pointer-events-auto inline-block rounded-md border border-map-border bg-map-primary-strong/90 px-2.5 py-1.5 text-base leading-none text-map-muted underline decoration-map-muted/40 underline-offset-4 transition-colors hover:text-map-text hover:decoration-mercedes-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:text-sm"
        >
          {t('satelliteShort')}
        </a>
      ) : null}
    </div>
  )
}
