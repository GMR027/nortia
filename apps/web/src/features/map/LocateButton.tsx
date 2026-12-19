import { LoaderCircle, LocateFixed } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { MapLocationError } from './useMapArea'

const ERROR_KEYS: Record<MapLocationError, string> = {
  consent: 'locateErrorConsent',
  denied: 'locateErrorDenied',
  unavailable: 'locateErrorUnavailable',
  timeout: 'locateErrorUnavailable',
  unsupported: 'locateErrorUnsupported',
}

type LocateButtonProps = {
  locating: boolean
  error: MapLocationError | null
  onLocate: () => void
}

export function LocateButton({
  locating,
  error,
  onLocate,
}: LocateButtonProps) {
  const { t } = useTranslation('map')

  return (
    <div className="pointer-events-none absolute bottom-24 right-3 z-30 flex max-w-[min(17rem,calc(100%-1.5rem))] flex-col items-end gap-2">
      {error ? (
        <p
          role="alert"
          className="pointer-events-auto rounded-xl border border-warning/40 bg-map-elevated/95 px-3 py-2 text-sm leading-snug text-map-text shadow-panel backdrop-blur"
        >
          {t(ERROR_KEYS[error])}
        </p>
      ) : null}
      <button
        type="button"
        onClick={onLocate}
        disabled={locating}
        aria-busy={locating || undefined}
        aria-label={locating ? t('locating') : t('locateMe')}
        title={locating ? t('locating') : t('locateMe')}
        className="pointer-events-auto grid size-12 place-items-center rounded-xl border border-map-border bg-map-primary-strong/95 text-map-text shadow-panel backdrop-blur transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-wait disabled:opacity-60"
      >
        {locating ? (
          <LoaderCircle
            aria-hidden="true"
            size={22}
            className="animate-spin"
          />
        ) : (
          <LocateFixed
            aria-hidden="true"
            size={22}
            className="text-mercedes-accent"
          />
        )}
      </button>
    </div>
  )
}
