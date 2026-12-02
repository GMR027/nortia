import { INITIAL_CITY } from '@nortia/shared'
import { LocaleSwitcher } from '@nortia/shared/i18n'
import { useTranslation } from 'react-i18next'
import { MapView } from './components/MapView'
import { Attribution } from './components/Attribution'

export default function App() {
  const { t } = useTranslation('map')

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-map-surface text-map-text">
      <MapView />

      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-center p-4 sm:justify-start sm:p-6">
        <section className="pointer-events-auto w-full max-w-lg rounded-2xl border border-map-border bg-map-elevated/95 px-5 py-4 shadow-panel backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-base font-semibold uppercase tracking-[0.22em] text-mercedes-accent">
              {t('eyebrow')}
            </p>
            <LocaleSwitcher />
          </div>
          <h1 className="mt-3 text-balance text-title font-semibold leading-tight sm:text-headline">
            {t('title')}
          </h1>
          <p className="mt-2 text-body leading-relaxed text-map-muted">
            {t('subtitle', {
              city: INITIAL_CITY.name,
              state: INITIAL_CITY.state,
            })}
          </p>
        </section>
      </div>

      <Attribution />
    </main>
  )
}
