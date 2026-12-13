import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  CheckCircle2,
  FileUp,
  LifeBuoy,
  LoaderCircle,
  Paperclip,
  Send,
  X,
} from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { createSupportTicket } from './api'
import {
  SUPPORT_CATEGORIES,
  formatTicketNumber,
  type SupportCategory,
} from './types'

const MAX_MESSAGE = 2000
const MAX_FILE_BYTES = 10 * 1024 * 1024
export const SUPPORT_ACCEPT =
  'image/jpeg,image/png,image/webp,application/pdf,text/plain'

const primaryButtonClass =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

const secondaryButtonClass =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-map-border bg-map-primary px-4 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'

function formatBytes(value: number): string {
  if (value < 1024 * 1024) return `${Math.ceil(value / 1024)} KB`
  return `${(value / (1024 * 1024)).toFixed(1)} MB`
}

export function SupportPage() {
  const { t } = useTranslation(['support', 'common'])
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [subject, setSubject] = useState('')
  const [category, setCategory] = useState<SupportCategory>('bug')
  const [message, setMessage] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [createdNumber, setCreatedNumber] = useState<number | null>(null)

  const chooseFile = (next: File | null) => {
    setFileError(null)
    if (!next) {
      setFile(null)
      return
    }

    if (!SUPPORT_ACCEPT.split(',').includes(next.type)) {
      setFileError(t('support:fileTypeError'))
      return
    }

    if (next.size > MAX_FILE_BYTES) {
      setFileError(t('support:fileSizeError'))
      return
    }

    setFile(next)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!user) return

    setError(null)
    setFileError(null)

    if (subject.trim().length < 3) {
      setError(t('support:subjectError'))
      return
    }

    if (!message.trim()) {
      setError(t('support:messageRequired'))
      return
    }

    if (message.length > MAX_MESSAGE) {
      setError(t('support:messageTooLong'))
      return
    }

    setSending(true)
    try {
      const ticket = await createSupportTicket(
        {
          subject: subject.trim(),
          message: message.trim(),
          category,
          attachment: file ? { file } : null,
        },
        user.id,
      )
      setCreatedNumber(ticket.ticket_number)
      await queryClient.invalidateQueries({
        queryKey: ['support-tickets', user.id],
      })
      setSubject('')
      setCategory('bug')
      setMessage('')
      setFile(null)
    } catch {
      setError(t('support:submitError'))
    } finally {
      setSending(false)
    }
  }

  if (createdNumber !== null) {
    return (
      <main className="min-h-dvh bg-map-primary px-4 py-8 text-map-text sm:px-6">
        <div className="mx-auto w-full max-w-2xl">
          <div className="rounded-2xl border border-success/40 bg-map-elevated p-6 text-center shadow-panel sm:p-8">
            <CheckCircle2
              aria-hidden="true"
              size={44}
              className="mx-auto text-success"
            />
            <h1 className="mt-4 text-title font-semibold leading-tight">
              {t('support:successTitle')}
            </h1>
            <p className="mt-2 text-body leading-relaxed text-map-muted">
              {t('support:successBody', {
                number: formatTicketNumber(createdNumber),
              })}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link to="/support/tickets" className={primaryButtonClass}>
                {t('support:viewTickets')}
              </Link>
              <button
                type="button"
                className={secondaryButtonClass}
                onClick={() => setCreatedNumber(null)}
              >
                {t('support:newTicket')}
              </button>
            </div>
          </div>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-dvh bg-map-primary px-4 py-6 text-map-text sm:px-6">
      <div className="mx-auto w-full max-w-2xl">
        <Link
          to="/map"
          className="inline-flex min-h-11 items-center gap-2 text-base text-map-muted underline decoration-map-muted/40 underline-offset-4 transition-colors hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <ArrowLeft aria-hidden="true" size={17} />
          {t('support:backToMap')}
        </Link>

        <header className="mt-4">
          <p className="text-base font-semibold uppercase tracking-[0.18em] text-mercedes-accent">
            Nortia
          </p>
          <h1 className="mt-2 flex items-center gap-2 text-title font-semibold leading-tight sm:text-headline">
            <LifeBuoy aria-hidden="true" size={28} />
            {t('support:title')}
          </h1>
          <p className="mt-2 text-body leading-relaxed text-map-muted">
            {t('support:subtitle')}
          </p>
        </header>

        <form
          className="mt-6 grid gap-5 rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6"
          onSubmit={(event) => void handleSubmit(event)}
        >
          {error ? (
            <p
              role="alert"
              className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-base text-danger"
            >
              {error}
            </p>
          ) : null}

          <label className="grid gap-1.5">
            <span className="text-base font-semibold">
              {t('support:subject')}
            </span>
            <input
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
              maxLength={120}
              required
              className="min-h-12 rounded-lg border border-map-border bg-map-primary px-3 text-base text-map-text placeholder:text-map-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              placeholder={t('support:subjectPlaceholder')}
            />
          </label>

          <label className="grid gap-1.5">
            <span className="text-base font-semibold">
              {t('support:category')}
            </span>
            <select
              value={category}
              onChange={(event) =>
                setCategory(event.target.value as SupportCategory)
              }
              className="min-h-12 rounded-lg border border-map-border bg-map-primary px-3 text-base text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              {SUPPORT_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {t(`support:categories.${item}`)}
                </option>
              ))}
            </select>
          </label>

          <label className="grid gap-1.5">
            <span className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-base font-semibold">
                {t('support:message')}
              </span>
              <span
                className={`text-sm ${
                  message.length > MAX_MESSAGE
                    ? 'text-danger'
                    : 'text-map-muted'
                }`}
              >
                {t('support:characterCount', {
                  count: message.length,
                  max: MAX_MESSAGE,
                })}
              </span>
            </span>
            <textarea
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              maxLength={MAX_MESSAGE + 1}
              required
              rows={8}
              className="rounded-lg border border-map-border bg-map-primary px-3 py-2 text-base leading-relaxed text-map-text placeholder:text-map-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              placeholder={t('support:messagePlaceholder')}
            />
          </label>

          <div className="grid gap-2">
            <span className="text-base font-semibold">
              {t('support:attachment')}
            </span>
            {file ? (
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-map-border bg-map-primary p-3">
                <Paperclip
                  aria-hidden="true"
                  size={19}
                  className="text-mercedes-accent"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base font-semibold">
                    {file.name}
                  </span>
                  <span className="text-sm text-map-muted">
                    {formatBytes(file.size)}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => chooseFile(null)}
                  className="inline-flex size-11 items-center justify-center rounded-lg text-map-muted hover:bg-map-surface hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  aria-label={t('support:removeAttachment')}
                >
                  <X aria-hidden="true" size={19} />
                </button>
              </div>
            ) : (
              <label className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-map-border bg-map-primary px-4 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus">
                <FileUp aria-hidden="true" size={19} />
                {t('support:chooseAttachment')}
                <input
                  type="file"
                  accept={SUPPORT_ACCEPT}
                  className="sr-only"
                  onChange={(event) => chooseFile(event.target.files?.[0] ?? null)}
                />
              </label>
            )}
            <p className="text-sm leading-snug text-map-muted">
              {t('support:attachmentHelp')}
            </p>
            {fileError ? (
              <p role="alert" className="text-sm text-danger">
                {fileError}
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-map-border pt-5">
            <Link to="/support/tickets" className={secondaryButtonClass}>
              {t('support:viewMyTickets')}
            </Link>
            <button
              type="submit"
              className={primaryButtonClass}
              disabled={sending || message.length > MAX_MESSAGE}
            >
              {sending ? (
                <LoaderCircle
                  aria-hidden="true"
                  size={19}
                  className="animate-spin"
                />
              ) : (
                <Send aria-hidden="true" size={19} />
              )}
              {sending ? t('support:sending') : t('support:submit')}
            </button>
          </div>
        </form>
      </div>
    </main>
  )
}
