import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { FileText, LoaderCircle } from 'lucide-react'
import { useLocale } from '@nortia/shared/i18n'
import { useAuth } from '../auth/AuthContext'
import { acceptLegalDocuments } from './api'
import { useLegalCheck } from './useLegalCheck'
import {
  LEGAL_ACCEPTANCES_QUERY_KEY,
  legalTitle,
  legalTypeToSlug,
  type LegalAcceptance,
} from './types'

const primaryButtonClass =
  'inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

function formatDate(value: string, locale: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(locale === 'en' ? 'en' : 'es', {
    dateStyle: 'medium',
  }).format(date)
}

export function LegalReacceptanceModal() {
  const { t } = useTranslation(['legal', 'common'])
  const { locale } = useLocale()
  const { user, isVerified, profile } = useAuth()
  const { missing, loading, error } = useLegalCheck()
  const queryClient = useQueryClient()
  const location = useLocation()
  const [checked, setChecked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const dialogRef = useRef<HTMLElement>(null)
  const checkboxRef = useRef<HTMLInputElement>(null)

  const onLegalPage = location.pathname.startsWith('/legal')
  const visible =
    Boolean(user && profile && isVerified) &&
    missing.length > 0 &&
    !loading &&
    !error &&
    !onLegalPage

  useEffect(() => {
    setChecked(false)
    setActionError(null)
  }, [missing.length])

  useEffect(() => {
    if (!visible) return
    checkboxRef.current?.focus()
  }, [visible])

  useEffect(() => {
    if (!visible) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        return
      }
      if (event.key !== 'Tab') return

      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled])',
      )
      if (!focusable || focusable.length === 0) return

      const first = focusable[0]
      const last = focusable[focusable.length - 1]

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [visible])

  if (!visible || !user) return null

  const handleAccept = async () => {
    setBusy(true)
    setActionError(null)
    try {
      await acceptLegalDocuments(missing.map((document) => document.id))
      const timestamp = new Date().toISOString()
      queryClient.setQueryData<LegalAcceptance[]>(
        [LEGAL_ACCEPTANCES_QUERY_KEY, user.id],
        (current) => [
          ...(current ?? []),
          ...missing.map((document) => ({
            document_id: document.id,
            accepted_at: timestamp,
            ip_hash: null,
          })),
        ],
      )
      void queryClient.invalidateQueries({
        queryKey: [LEGAL_ACCEPTANCES_QUERY_KEY, user.id],
        exact: true,
      })
    } catch {
      setActionError(t('reacceptError'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="legal-reaccept-title"
      aria-describedby="legal-reaccept-body"
      className="fixed inset-0 z-[100] grid place-items-center bg-map-ink/85 p-4 backdrop-blur-sm"
    >
      <section
        ref={dialogRef}
        className="w-full max-w-lg rounded-2xl border border-map-border bg-map-elevated p-5 text-map-text shadow-panel sm:p-6"
      >
        <span className="inline-flex size-12 items-center justify-center rounded-full bg-mercedes-accent text-accent-contrast">
          <FileText aria-hidden="true" size={24} />
        </span>
        <h1
          id="legal-reaccept-title"
          className="mt-4 text-title font-semibold leading-tight"
        >
          {t('reacceptTitle')}
        </h1>
        <p
          id="legal-reaccept-body"
          className="mt-2 text-body leading-relaxed text-map-muted"
        >
          {t('reacceptBody')}
        </p>

        <ul className="mt-4 grid gap-2">
          {missing.map((document) => (
            <li
              key={document.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-map-border/70 bg-map-primary/60 px-3 py-2"
            >
              <a
                href={`/legal/${legalTypeToSlug(document.type)}?version=${document.id}`}
                target="_blank"
                rel="noreferrer"
                className="text-base font-semibold text-mercedes-accent underline decoration-mercedes-accent/40 underline-offset-4 hover:decoration-mercedes-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                {legalTitle(document, locale)}
              </a>
              <span className="text-sm text-map-muted">
                v{document.version} ·{' '}
                {formatDate(document.effective_at, locale)}
              </span>
            </li>
          ))}
        </ul>

        <label className="mt-4 flex min-h-11 cursor-pointer items-start gap-3">
          <input
            ref={checkboxRef}
            type="checkbox"
            checked={checked}
            onChange={(event) => setChecked(event.target.checked)}
            disabled={busy}
            className="mt-1 size-5 shrink-0 accent-mercedes-accent"
          />
          <span className="text-sm leading-relaxed text-map-text">
            {t('reacceptCheckbox')}
          </span>
        </label>

        {actionError ? (
          <p role="alert" className="mt-3 text-sm leading-snug text-danger">
            {actionError}
          </p>
        ) : null}

        <button
          type="button"
          onClick={() => void handleAccept()}
          disabled={!checked || busy}
          className={`${primaryButtonClass} mt-4`}
        >
          {busy ? (
            <LoaderCircle
              aria-hidden="true"
              size={18}
              className="animate-spin"
            />
          ) : (
            <FileText aria-hidden="true" size={18} />
          )}
          {busy ? t('reacceptBusy') : t('reacceptButton')}
        </button>
      </section>
    </div>
  )
}
