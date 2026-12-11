import { AlertTriangle, LoaderCircle, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'

type OffRouteCardProps = {
  recalculating: boolean
  error: boolean
  onRecalculate: () => void
}

export function OffRouteCard({
  recalculating,
  error,
  onRecalculate,
}: OffRouteCardProps) {
  const { t } = useTranslation('navigation')

  return (
    <section
      role="alert"
      className="w-full max-w-lg rounded-2xl border border-warning/60 bg-map-elevated/95 p-4 text-map-text shadow-panel"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle
          aria-hidden="true"
          size={24}
          className="mt-0.5 shrink-0 text-warning"
        />
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold leading-tight">
            {t('offRouteTitle')}
          </h2>
          <p className="mt-1 text-sm leading-snug text-map-muted">
            {error
              ? t('recalculateError')
              : recalculating
                ? t('offRouteAuto')
                : t('offRouteBody')}
          </p>
          <button
            type="button"
            onClick={onRecalculate}
            disabled={recalculating}
            className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-lg bg-mercedes-accent px-4 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60"
          >
            {recalculating ? (
              <LoaderCircle
                aria-hidden="true"
                size={18}
                className="animate-spin"
              />
            ) : (
              <RefreshCw aria-hidden="true" size={18} />
            )}
            {recalculating
              ? t('recalculating')
              : error
                ? t('retry')
                : t('recalculate')}
          </button>
        </div>
      </div>
    </section>
  )
}
