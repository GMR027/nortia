import { useTranslation } from 'react-i18next'

type ErrorScreenProps = {
  onRetry: () => void
  homeHref: string
  homeLabel: string
}

/** Pantalla de recuperación. No depende de sesión, red ni otros proveedores. */
export function ErrorScreen({ onRetry, homeHref, homeLabel }: ErrorScreenProps) {
  const { t } = useTranslation('errors')

  return (
    <main
      role="alert"
      data-testid="error-screen"
      className="grid min-h-dvh place-items-center bg-map-primary px-5 py-8 text-map-text"
    >
      <div className="w-full max-w-md rounded-2xl border border-map-border bg-map-elevated p-6 shadow-panel">
        <h1 className="text-title font-semibold leading-tight">
          {t('crashTitle')}
        </h1>
        <p className="mt-2 text-base text-map-muted">{t('crashBody')}</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex min-h-11 items-center rounded-lg bg-mercedes-accent px-4 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft"
          >
            {t('crashRetry')}
          </button>
          {/* Un enlace normal recarga la app y descarta el estado que falló. */}
          <a
            href={homeHref}
            className="inline-flex min-h-11 items-center rounded-lg border border-map-border px-4 text-base font-semibold text-map-text transition-colors hover:bg-map-surface"
          >
            {homeLabel}
          </a>
        </div>
      </div>
    </main>
  )
}
