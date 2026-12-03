import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

export type SavePromptMode = 'guest' | 'verify' | 'soon'

const secondaryLinkClass =
  'inline-flex min-h-12 items-center justify-center rounded-lg border border-map-border bg-map-primary px-5 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'

const primaryLinkClass =
  'inline-flex min-h-12 items-center justify-center rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'

export function SavePlacePrompt({
  mode,
  onClose,
}: {
  mode: SavePromptMode
  onClose: () => void
}) {
  const { t } = useTranslation('map')
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    closeRef.current?.focus()

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const title =
    mode === 'guest'
      ? t('guestTitle')
      : mode === 'verify'
        ? t('verifyToSaveTitle')
        : t('soonTitle')

  const body =
    mode === 'guest'
      ? t('guestBody')
      : mode === 'verify'
        ? t('verifyToSaveBody')
        : t('soonBody')

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-map-ink/80 px-5 py-10">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="save-prompt-title"
        className="w-full max-w-md rounded-2xl border border-map-border bg-map-elevated p-6 text-map-text shadow-panel"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="save-prompt-title" className="text-title font-semibold leading-tight">
            {title}
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="min-h-11 shrink-0 rounded-lg px-2 text-base font-medium text-map-muted underline decoration-map-muted/40 underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {t('close')}
          </button>
        </div>

        <p className="mt-3 text-body leading-relaxed text-map-muted">{body}</p>

        {mode === 'guest' ? (
          <div className="mt-6 grid gap-3">
            <Link to="/register" className={primaryLinkClass} onClick={onClose}>
              {t('guestCreate')}
            </Link>
            <Link to="/login" className={secondaryLinkClass} onClick={onClose}>
              {t('guestSignIn')}
            </Link>
            <button
              type="button"
              onClick={onClose}
              className="min-h-12 text-base font-medium text-map-muted underline decoration-map-muted/40 underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              {t('guestContinue')}
            </button>
          </div>
        ) : null}

        {mode === 'verify' ? (
          <div className="mt-6 grid gap-3">
            <Link to="/verify" className={primaryLinkClass} onClick={onClose}>
              {t('verifyToSaveCta')}
            </Link>
            <button type="button" className={secondaryLinkClass} onClick={onClose}>
              {t('close')}
            </button>
          </div>
        ) : null}

        {mode === 'soon' ? (
          <div className="mt-6">
            <button type="button" className={primaryLinkClass + ' w-full'} onClick={onClose}>
              {t('close')}
            </button>
          </div>
        ) : null}
      </section>
    </div>
  )
}
