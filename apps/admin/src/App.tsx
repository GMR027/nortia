import { useEffect } from 'react'
import { LocaleSwitcher } from '@nortia/shared/i18n'
import { useTranslation } from 'react-i18next'

const moduleKeys = ['notices', 'reports', 'tickets', 'exports'] as const

export default function App() {
  const { t } = useTranslation('common')

  useEffect(() => {
    document.title = t('admin.documentTitle')
  }, [t])

  return (
    <main className="min-h-dvh bg-map-primary px-5 py-10 text-map-text sm:px-8">
      <div className="mx-auto w-full max-w-3xl">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-base font-semibold uppercase tracking-[0.22em] text-mercedes-accent">
              {t('admin.eyebrow')}
            </p>
            <h1 className="mt-3 text-headline font-semibold leading-tight sm:text-display">
              {t('admin.title')}
            </h1>
          </div>
          <LocaleSwitcher />
        </header>

        <p className="mt-3 max-w-xl text-body-lg leading-relaxed text-map-muted">
          {t('admin.subtitle')}
        </p>

        <section className="mt-8 rounded-xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
          <h2 className="text-title font-semibold">{t('admin.modulesTitle')}</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {moduleKeys.map((key) => (
              <li
                key={key}
                className="rounded-lg border border-map-border/70 bg-map-primary-strong/40 px-4 py-3 text-body text-map-text/90"
              >
                {t(`admin.modules.${key}`)}
              </li>
            ))}
          </ul>
        </section>

        <p className="mt-8 text-body leading-relaxed text-map-muted">
          {t('admin.footer')}
        </p>
      </div>
    </main>
  )
}
