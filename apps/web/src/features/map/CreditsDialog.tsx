import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

const links = [
  { key: 'osm', labelKey: 'osm', href: 'https://www.openstreetmap.org/copyright' },
  {
    key: 'overpass',
    labelKey: 'overpass',
    href: 'https://wiki.openstreetmap.org/wiki/Overpass_API',
  },
  { key: 'openfreemap', labelKey: 'tiles', href: 'https://openfreemap.org/' },
  { key: 'eox', labelKey: 'satellite', href: 'https://s2maps.eu/' },
  {
    key: 'aws',
    labelKey: 'terrain',
    href: 'https://registry.opendata.aws/terrain-tiles/',
  },
  { key: 'valhalla', labelKey: 'valhalla', href: 'https://valhalla.github.io/valhalla/' },
  {
    key: 'nominatim',
    labelKey: 'nominatim',
    href: 'https://nominatim.openstreetmap.org/',
  },
  { key: 'wikipedia', labelKey: 'wikipedia', href: 'https://www.wikipedia.org/' },
  { key: 'piper', labelKey: 'piper', href: 'https://github.com/rhasspy/piper' },
] as const

export function CreditsDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('legal')

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-map-ink/80 px-5 py-10">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="credits-title"
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-map-border bg-map-elevated p-6 text-map-text shadow-panel"
      >
        <h2 id="credits-title" className="text-title font-semibold leading-tight">
          {t('creditsTitle')}
        </h2>
        <p className="mt-2 text-body leading-relaxed text-map-muted">
          {t('creditsIntro')}
        </p>

        <ul className="mt-5 grid gap-2">
          {links.map((link) => (
            <li key={link.key}>
              <a
                href={link.href}
                target="_blank"
                rel="noreferrer noopener"
                className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-map-border bg-map-primary px-3 text-base text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <span>{t(link.labelKey)}</span>
                <span aria-hidden="true" className="text-mercedes-accent">
                  ↗
                </span>
              </a>
            </li>
          ))}
        </ul>

        <button
          type="button"
          className="mt-6 min-h-12 w-full rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          onClick={onClose}
        >
          {t('closeCredits')}
        </button>
      </section>
    </div>
  )
}
