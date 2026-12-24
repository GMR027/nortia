import { useEffect } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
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
  Plus,
  RefreshCw,
} from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { BrandLogo } from '../../components/BrandLogo'
import { fetchSupportInbox } from './api'
import { SupportThread } from './SupportThread'
import {
  formatSupportDate,
  formatTicketNumber,
  isTeamRole,
  supportStatusTone,
  type SupportConversation,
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

function ConversationRow({
  conversation,
  open,
  team,
  onToggle,
}: {
  conversation: SupportConversation
  open: boolean
  team: boolean
  onToggle: () => void
}) {
  const { t } = useTranslation('support')
  const { locale } = useLocale()
  const tone = supportStatusTone(conversation.status)

  return (
    <article
      id={conversation.id}
      className={`scroll-mt-6 rounded-2xl border bg-map-elevated shadow-panel ${
        open
          ? 'border-mercedes-accent ring-1 ring-mercedes-accent/40'
          : 'border-map-border'
      }`}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="block w-full rounded-2xl p-5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <span className="flex flex-wrap items-start justify-between gap-3">
          <span className="min-w-0">
            <span className="block font-mono text-sm text-mercedes-accent">
              {formatTicketNumber(conversation.ticket_number)}
              {conversation.person ? ` · ${conversation.person}` : ''}
            </span>
            <span className="mt-1 block text-title font-semibold leading-tight">
              {conversation.subject}
            </span>
          </span>
          <span className="flex items-center gap-2">
            {conversation.unread ? (
              <span className="inline-flex min-h-8 items-center rounded-full bg-mercedes-accent px-3 text-sm font-semibold text-accent-contrast">
                {t('unread')}
              </span>
            ) : null}
            <span
              className={`inline-flex min-h-8 items-center rounded-full border px-3 text-sm font-semibold ${TONE_CLASSES[tone]}`}
            >
              {t(`status.${conversation.status}`)}
            </span>
          </span>
        </span>
        <span className="mt-2 flex flex-wrap items-center gap-3 text-sm text-map-muted">
          <span>{t(`categories.${conversation.category}`)}</span>
          <span className="inline-flex items-center gap-1">
            <Clock3 aria-hidden="true" size={14} />
            {formatSupportDate(conversation.last_at, locale)}
          </span>
        </span>
        {!open && conversation.last_body ? (
          <span className="mt-2 line-clamp-2 block text-base text-map-muted">
            {conversation.last_from_team === team ? `${t('you')}: ` : ''}
            {conversation.last_body}
          </span>
        ) : null}
      </button>
      {open ? (
        <div className="px-5 pb-5">
          <SupportThread conversation={conversation} team={team} />
        </div>
      ) : null}
    </article>
  )
}

/** Conversaciones propias o, con `team`, la bandeja del equipo. */
export function SupportTicketsPage({ team = false }: { team?: boolean }) {
  const { t } = useTranslation(['support', 'common'])
  const { user, profile } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const openId = searchParams.get('ticket')
  const isAdmin = isTeamRole(profile?.role)
  const allowed = !team || isAdmin
  const ticketsQuery = useQuery({
    queryKey: ['support-inbox', user?.id, team],
    queryFn: () => fetchSupportInbox(team),
    enabled: Boolean(user?.id) && allowed,
    staleTime: 15_000,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  })
  const tickets = ticketsQuery.data ?? []
  const loaded = tickets.length > 0

  useEffect(() => {
    if (!openId || !loaded) return
    document
      .getElementById(openId)
      ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [loaded, openId])

  if (!allowed) return <Navigate to="/support/tickets" replace />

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
            <BrandLogo size={28} />
            <h1 className="mt-2 flex items-center gap-2 text-title font-semibold leading-tight sm:text-headline">
              <LifeBuoy aria-hidden="true" size={28} />
              {t(team ? 'support:inboxTitle' : 'support:ticketsTitle')}
            </h1>
            <p className="mt-2 text-body leading-relaxed text-map-muted">
              {t(team ? 'support:inboxSubtitle' : 'support:ticketsSubtitle')}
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
            {team ? null : (
              <Link to="/support" className={primaryButtonClass}>
                <Plus aria-hidden="true" size={18} />
                {t('support:newTicket')}
              </Link>
            )}
          </div>
        </header>

        {isAdmin ? (
          <Link
            to={team ? '/support/tickets' : '/support/inbox'}
            className={`${secondaryButtonClass} mt-4`}
          >
            <Inbox aria-hidden="true" size={18} />
            {t(team ? 'support:ticketsTitle' : 'support:inboxTitle')}
          </Link>
        ) : null}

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
              {t(team ? 'support:inboxEmptyTitle' : 'support:emptyTitle')}
            </h2>
            <p className="mt-2 text-base leading-relaxed text-map-muted">
              {t(team ? 'support:inboxEmptyBody' : 'support:emptyBody')}
            </p>
            {team ? null : (
              <Link to="/support" className={`${primaryButtonClass} mt-5`}>
                <FileUp aria-hidden="true" size={18} />
                {t('support:createTicket')}
              </Link>
            )}
          </div>
        ) : (
          <div className="mt-6 grid gap-4">
            {tickets.map((ticket) => (
              <ConversationRow
                key={ticket.id}
                conversation={ticket}
                team={team}
                open={ticket.id === openId}
                onToggle={() =>
                  setSearchParams(
                    ticket.id === openId ? {} : { ticket: ticket.id },
                    { replace: true },
                  )
                }
              />
            ))}
          </div>
        )}
      </div>
    </main>
  )
}
