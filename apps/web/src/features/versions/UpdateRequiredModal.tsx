import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowUpCircle, LoaderCircle } from 'lucide-react'
import { useVersionCheck } from './useVersionCheck'

const primaryButtonClass =
  'inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

export function UpdateRequiredModal() {
  const { t } = useTranslation('announcements')
  const { requiresUpdate, appVersion, currentVersion, minSupportedVersion } =
    useVersionCheck()
  const [busy, setBusy] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!requiresUpdate) return
    buttonRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') event.preventDefault()
      if (event.key === 'Tab') {
        event.preventDefault()
        buttonRef.current?.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [requiresUpdate])

  if (!requiresUpdate) return null

  const handleUpdate = async () => {
    setBusy(true)
    try {
      const registration = await navigator.serviceWorker
        ?.getRegistration()
        .catch(() => undefined)
      await registration?.update().catch(() => undefined)
    } finally {
      window.location.reload()
    }
  }

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="update-required-title"
      aria-describedby="update-required-body"
      className="fixed inset-0 z-[100] grid place-items-center bg-map-ink/85 p-4 backdrop-blur-sm"
    >
      <section className="w-full max-w-md rounded-2xl border border-map-border bg-map-elevated p-5 text-map-text shadow-panel sm:p-6">
        <span className="inline-flex size-12 items-center justify-center rounded-full bg-mercedes-accent text-accent-contrast">
          <ArrowUpCircle aria-hidden="true" size={26} />
        </span>
        <h1
          id="update-required-title"
          className="mt-4 text-title font-semibold leading-tight sm:text-headline"
        >
          {t('update.title')}
        </h1>
        <p
          id="update-required-body"
          className="mt-2 text-body leading-relaxed text-map-muted"
        >
          {t('update.body')}
        </p>

        <dl className="mt-4 grid gap-2 rounded-xl border border-map-border/70 bg-map-primary/60 p-3 text-sm">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-map-muted">{t('update.appVersion')}</dt>
            <dd className="font-semibold">{appVersion}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-map-muted">{t('update.minimum')}</dt>
            <dd className="font-semibold">{minSupportedVersion ?? '—'}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-map-muted">{t('update.latest')}</dt>
            <dd className="font-semibold">{currentVersion ?? '—'}</dd>
          </div>
        </dl>

        <button
          ref={buttonRef}
          type="button"
          onClick={() => void handleUpdate()}
          disabled={busy}
          className={`${primaryButtonClass} mt-5`}
        >
          {busy ? (
            <LoaderCircle
              aria-hidden="true"
              size={18}
              className="animate-spin"
            />
          ) : (
            <ArrowUpCircle aria-hidden="true" size={18} />
          )}
          {busy ? t('update.updating') : t('update.updateNow')}
        </button>
      </section>
    </div>
  )
}
