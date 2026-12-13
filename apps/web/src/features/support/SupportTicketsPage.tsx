import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useLocale } from '@nortia/shared/i18n'
import {
  ArrowLeft,
  Clock3,
  FileUp,
  Inbox,
  LifeBuoy,
  LoaderCircle,
  MessageSquare,
  Paperclip,
  Plus,
  RefreshCw,
} from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { fetchMyTickets, signedSupportUrl } from './api'
import {
  formatTicketNumber,
  supportStatusTone,
  type SupportTicketRow,
} from './types'

const primaryButtonClass =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'

const secondaryButtonClass =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-map-border bg-map-primary px-4 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'

const TONE_CLASSES = {
  accent: 'border-mercedes-accent/50 bg-mercedes-accent/10 text-mercedes-accent',
  success: 'border-success/40 bg-success/10 text-success',
  warning: 'border-warning/50 bg-warning/10 text-warning',
  neutral: 'border-map-border bg-map-primary text-map-muted',
} as const

function formatDate(value: string | null, locale: string): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat(locale === 'en' ? 'en' : 'es', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

function TicketCard({
  ticket,
  highlighted,
  attachmentUrl,
}: {
  ticket: SupportTicketRow
  highlighted: boolean
  attachmentUrl: string | null
}) {
  const { t } = useTranslation('support')
  const { locale } = useLocale()
  const tone = supportStatusTone(ticket.status)

  return (
    <article
      id={ticket.id}
      className={`scroll-mt-6 rounded-2xl border bg-map-elevated p-5 shadow-panel sm:p-6 ${
        highlighted
          ? 'border-mercedes-accent ring-1 ring-mercedes-accent/40'
          : 'border-map-border'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-sm text-mercedes-accent">
            {formatTicketNumber(ticket.ticket_number)}
          </p>
          <h2 className="mt-1 text-title font-semibold leading-tight">
            {ticket.subject}
          </h2>
        </div>
        <span
          className={`inline-flex min-h-8 items-center rounded-full border px-3 text-sm font-semibold ${TONE_CLASSES[tone]}`}
        >
          {t(`status.${ticket.status}`)}
        </span>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-map-muted">
        <span>{t(`categories.${ticket.category}`)}</span>
        <span className="inline-flex items-center gap-1">
          <Clock3 aria-hidden="true" size={14} />
          {formatDate(ticket.created_at, locale)}
        </span>
      </div>

      <p className="mt-4 whitespace-pre-line text-base leading-relaxed text-map-muted">
        {ticket.description}
      </p>

      {ticket.admin_notes ? (
        <div className="mt-4 rounded-xl border border-map-border bg-map-primary p-4">
          <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-mercedes-accent">
            <MessageSquare aria-hidden="true" size={15} />
            {t('teamResponse')}
          </p>
          <p className="mt-2 whitespace-pre-line text-base leading-relaxed text-map-text">
            {ticket.admin_notes}
          </p>
          {ticket.admin_notes_at ? (
            <p className="mt-2 text-xs text-map-muted">
              {formatDate(ticket.admin_notes_at, locale)}
            </p>
          ) : null}
        </div>
      ) : null}

      {ticket.attachment_name ? (
        <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
          <Paperclip
            aria-hidden="true"
            size={15}
            className="text-mercedes-accent"
          />
          {attachmentUrl ? (
            <a
              href={attachmentUrl}
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-mercedes-accent underline decoration-mercedes-accent/40 underline-offset-4"
            >
              {ticket.attachment_name}
            </a>
          ) : (
            <span className="text-map-muted">{ticket.attachment_name}</span>
          )}
        </div>
      ) : null}
    </article>
  )
}

export function SupportTicketsPage() {
  const { t } = useTranslation(['support', 'common'])
  const { user } = useAuth()
  const [searchParams] = useSearchParams()
  const highlightedId = searchParams.get('ticket')
  const ticketsQuery = useQuery({
    queryKey: ['support-tickets', user?.id],
    queryFn: fetchMyTickets,
    enabled: Boolean(user?.id),
    staleTime: 15_000,
    refetchOnWindowFocus: true,
  })
  const [attachmentUrls, setAttachmentUrls] = useState<Record<string, string>>({})

  const tickets = useMemo(
    () => ticketsQuery.data ?? [],
    [ticketsQuery.data],
  )

  useEffect(() => {
    let active = true
    const load = async () => {
      const entries = await Promise.all(
        tickets
          .filter((ticket) => ticket.attachment_bucket && ticket.attachment_path)
          .map(async (ticket) => {
            const url = await signedSupportUrl(
              ticket.attachment_bucket!,
              ticket.attachment_path!,
            )
            return [ticket.id, url] as const
          }),
      )
      if (!active) return
      const next: Record<string, string> = {}
      for (const [id, url] of entries) {
        if (url) next[id] = url
      }
      setAttachmentUrls(next)
    }
    void load()
    return () => {
      active = false
    }
  }, [tickets])

  useEffect(() => {
    if (!highlightedId) return
    const element = document.getElementById(highlightedId)
    element?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [highlightedId, tickets.length])

  return (
    <main className="min-h-dvh bg-map-primary px-4 py-6 text-map-text sm:px-6">
      <div className="mx-auto w-full max-w-3xl">
        <Link
          to="/map"
          className="inline-flex min-h-11 items-center gap-2 text-base text-map-muted underline decoration-map-muted/40 underline-offset-4 transition-colors hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <ArrowLeft aria-hidden="true" size={17} />
          {t('support:backToMap')}
        </Link>

        <header className="mt-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-base font-semibold uppercase tracking-[0.18em] text-mercedes-accent">
              Nortia
            </p>
            <h1 className="mt-2 flex items-center gap-2 text-title font-semibold leading-tight sm:text-headline">
              <LifeBuoy aria-hidden="true" size={28} />
              {t('support:ticketsTitle')}
            </h1>
            <p className="mt-2 text-body leading-relaxed text-map-muted">
              {t('support:ticketsSubtitle')}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              className={secondaryButtonClass}
              onClick={() => void ticketsQuery.refetch()}
              disabled={ticketsQuery.isFetching}
            >
              <RefreshCw
                aria-hidden="true"
                size={17}
                className={ticketsQuery.isFetching ? 'animate-spin' : ''}
              />
              {t('support:refresh')}
            </button>
            <Link to="/support" className={primaryButtonClass}>
              <Plus aria-hidden="true" size={18} />
              {t('support:newTicket')}
            </Link>
          </div>
        </header>

        {ticketsQuery.error ? (
          <div
            role="alert"
            className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-base text-danger"
          >
            {t('support:ticketsError')}
            <button
              type="button"
              className={secondaryButtonClass}
              onClick={() => void ticketsQuery.refetch()}
            >
              {t('common:retry')}
            </button>
          </div>
        ) : null}

        {ticketsQuery.isLoading ? (
          <p className="mt-8 flex items-center gap-2 text-base text-map-muted">
            <LoaderCircle aria-hidden="true" size={18} className="animate-spin" />
            {t('support:ticketsLoading')}
          </p>
        ) : tickets.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-map-border bg-map-elevated p-8 text-center shadow-panel">
            <Inbox
              aria-hidden="true"
              size={42}
              className="mx-auto text-mercedes-accent"
            />
            <h2 className="mt-4 text-title font-semibold">
              {t('support:emptyTitle')}
            </h2>
            <p className="mt-2 text-base leading-relaxed text-map-muted">
              {t('support:emptyBody')}
            </p>
            <Link to="/support" className={`${primaryButtonClass} mt-5`}>
              <FileUp aria-hidden="true" size={18} />
              {t('support:createTicket')}
            </Link>
          </div>
        ) : (
          <div className="mt-6 grid gap-4">
            {tickets.map((ticket) => (
              <TicketCard
                key={ticket.id}
                ticket={ticket}
                highlighted={ticket.id === highlightedId}
                attachmentUrl={attachmentUrls[ticket.id] ?? null}
              />
            ))}
          </div>
        )}
      </div>
    </main>
  )
}
