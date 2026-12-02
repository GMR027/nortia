import { useState, type ReactNode } from 'react'
import { hasStoredLocale, type Locale } from './config'
import { useLocale } from './useLocale'

/**
 * Primera visita: pedimos el idioma antes de mostrar la app.
 * Después, la persona puede cambiarlo desde el selector o desde Ajustes.
 */
export function LocaleGate({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(() => hasStoredLocale())
  const { changeLocale } = useLocale()

  if (ready) return <>{children}</>

  const choose = async (locale: Locale) => {
    await changeLocale(locale)
    setReady(true)
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-map-primary px-5 py-10 text-map-text">
      <section className="w-full max-w-md rounded-2xl border border-map-border bg-map-elevated p-6 shadow-panel sm:p-8">
        <p className="text-base font-semibold uppercase tracking-[0.22em] text-mercedes-accent">
          Nortia
        </p>
        <h1 className="mt-4 text-headline font-semibold leading-tight">Elige tu idioma</h1>
        <p className="mt-1 text-body-lg text-map-muted">Choose your language</p>

        <div className="mt-8 grid gap-3" role="group" aria-label="Idioma / Language">
          <button
            type="button"
            onClick={() => void choose('es')}
            className="min-h-12 rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            Español
          </button>
          <button
            type="button"
            onClick={() => void choose('en')}
            className="min-h-12 rounded-lg border border-map-border bg-map-primary px-5 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            English
          </button>
        </div>

        <p className="mt-6 text-base leading-relaxed text-map-muted">
          Puedes cambiarlo cuando quieras con el selector. · You can change it anytime with the
          selector.
        </p>
      </section>
    </main>
  )
}
