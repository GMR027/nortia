import { useEffect, useMemo } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowLeft,
  Info,
  LoaderCircle,
  Megaphone,
  Sparkles,
  TriangleAlert,
} from 'lucide-react'
import { useLocale } from '@nortia/shared/i18n'
import { useAuth } from '../auth/AuthContext'
import { FormAlert } from '../auth/FormAlert'
import { fetchAnnouncementReads, fetchNoticeHistory } from './api'
import {
  ANNOUNCEMENTS_QUERY_KEY,
  ANNOUNCEMENT_READS_QUERY_KEY,
  noticeBody,
  noticeTitle,
  type NoticeRow,
  type NoticeSeverity,
} from './types'

const SEVERITY_STYLES: Record<
  NoticeSeverity,
  { chip: string; icon: typeof Info }
> = {
  critical: { chip: 'border-danger/40 bg-danger/10 text-danger', icon: TriangleAlert },
  warning: { chip: 'border-warning/40 bg-warning/10 text-warning', icon: TriangleAlert },
  info: {
    chip: 'border-mercedes-blue-gray/40 bg-mercedes-blue-gray/10 text-mercedes-blue-gray-soft',
    icon: Info,
  },
}

function formatDate(value: string, locale: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(locale === 'en' ? 'en' : 'es', {
    dateStyle: 'medium',
  }).format(date)
}

function isActive(notice: NoticeRow, now: Date): boolean {
  if (!notice.is_active) return false
  const starts = new Date(notice.starts_at).getTime()
  if (Number.isNaN(starts) || starts > now.getTime()) return false
  if (!notice.ends_at) return true
  const ends = new Date(notice.ends_at).getTime()
  return !Number.isNaN(ends) && ends > now.getTime()
}

function NoticeCard({
  notice,
  locale,
  highlighted,
  read,
  dismissed,
}: {
  notice: NoticeRow
  locale: string
  highlighted: boolean
  read: boolean
  dismissed: boolean
}) {
  const { t } = useTranslation('announcements')
  const style = SEVERITY_STYLES[notice.severity] ?? SEVERITY_STYLES.info
  const Icon = style.icon
  const active = isActive(notice, new Date())

  return (
    <article
      id={notice.id}
      className={`scroll-mt-6 rounded-2xl border bg-map-elevated p-5 shadow-panel sm:p-6 ${
        highlighted
          ? 'border-mercedes-accent ring-1 ring-mercedes-accent/40'
          : 'border-map-border'
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide ${style.chip}`}
        >
          <Icon aria-hidden="true" size={13} />
          {t(`banner.severity.${notice.severity}`)}
        </span>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide ${
            active
              ? 'bg-success/15 text-success'
              : 'bg-map-surface text-map-muted'
          }`}
        >
          {active ? t('history.active') : t('history.ended')}
        </span>
        {read ? (
          <span className="text-xs font-medium text-map-muted">
            {t('history.read')}
          </span>
        ) : null}
        {dismissed ? (
          <span className="text-xs font-medium text-map-muted">
            {t('history.dismissed')}
          </span>
        ) : null}
      </div>

      <h2 className="mt-3 text-title font-semibold leading-tight">
        {noticeTitle(notice, locale)}
      </h2>
      <p className="mt-2 whitespace-pre-line text-body leading-relaxed text-map-muted">
        {noticeBody(notice, locale)}
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-map-muted">
        <span>
          {t('history.published', {
            date: formatDate(notice.starts_at, locale),
          })}
        </span>
        {notice.ends_at ? (
          <span>
            {t('history.until', {
              date: formatDate(notice.ends_at, locale),
            })}
          </span>
        ) : null}
        {notice.link_url ? (
          <a
            href={notice.link_url}
            className="font-semibold text-mercedes-accent underline decoration-mercedes-accent/40 underline-offset-4 hover:decoration-mercedes-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            target="_blank"
            rel="noreferrer"
          >
            {t('history.openLink')}
          </a>
        ) : null}
      </div>
    </article>
  )
}

export function AnnouncementsPage() {
  const { t } = useTranslation(['announcements', 'common', 'auth'])
  const { locale } = useLocale()
  const { user } = useAuth()
  const location = useLocation()
  const highlightedId = location.hash.slice(1)

  const noticesQuery = useQuery({
    queryKey: [ANNOUNCEMENTS_QUERY_KEY, 'history'],
    queryFn: fetchNoticeHistory,
    staleTime: 30_000,
  })

  const readsQuery = useQuery({
    queryKey: [ANNOUNCEMENT_READS_QUERY_KEY, user?.id],
    queryFn: () => fetchAnnouncementReads(user!.id),
    enabled: Boolean(user?.id),
    staleTime: 15_000,
  })

  const readsById = useMemo(
    () =>
      new Map(
        (readsQuery.data ?? []).map((read) => [read.announcement_id, read]),
      ),
    [readsQuery.data],
  )

  useEffect(() => {
    if (!highlightedId) return
    document
      .getElementById(highlightedId)
      ?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }, [highlightedId, noticesQuery.data?.length])

  return (
    <main className="min-h-dvh bg-map-primary px-4 py-6 text-map-text sm:px-6">
      <div className="mx-auto w-full max-w-3xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/map"
            className="inline-flex min-h-11 items-center gap-2 text-base text-map-muted underline decoration-map-muted/40 underline-offset-4 transition-colors hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <ArrowLeft aria-hidden="true" size={17} />
            {t('auth:backToMap')}
          </Link>
          <Link
            to="/whats-new"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-map-border bg-map-primary px-3 text-sm font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <Sparkles aria-hidden="true" size={16} />
            {t('history.viewWhatsNew')}
          </Link>
        </div>

        <header className="mt-5">
          <p className="text-base font-semibold uppercase tracking-[0.18em] text-mercedes-accent">
            Nortia
          </p>
          <h1 className="mt-2 flex items-center gap-2 text-title font-semibold leading-tight sm:text-headline">
            <Megaphone aria-hidden="true" size={28} />
            {t('history.title')}
          </h1>
          <p className="mt-2 text-body leading-relaxed text-map-muted">
            {t('history.subtitle')}
          </p>
        </header>

        {!user ? (
          <p className="mt-5 rounded-xl border border-map-border bg-map-elevated px-4 py-3 text-base leading-relaxed text-map-muted">
            {t('history.guestNote')}{' '}
            <Link
              to="/login"
              className="font-semibold text-mercedes-accent underline decoration-mercedes-accent/40 underline-offset-4 hover:decoration-mercedes-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              {t('history.signIn')}
            </Link>
          </p>
        ) : null}

        <div className="mt-6 grid gap-4">
          {noticesQuery.isLoading ? (
            <div className="flex items-center gap-3 rounded-2xl border border-map-border bg-map-elevated p-5 text-map-muted">
              <LoaderCircle
                aria-hidden="true"
                size={20}
                className="animate-spin"
              />
              {t('common:loading')}
            </div>
          ) : null}

          {noticesQuery.error ? (
            <FormAlert message={t('history.loadError')} />
          ) : null}

          {!noticesQuery.isLoading &&
          !noticesQuery.error &&
          (noticesQuery.data ?? []).length === 0 ? (
            <div className="rounded-2xl border border-map-border bg-map-elevated p-6 text-center">
              <span className="mx-auto inline-flex size-12 items-center justify-center rounded-full bg-map-surface text-map-muted">
                <Megaphone aria-hidden="true" size={22} />
              </span>
              <p className="mt-3 text-base text-map-muted">
                {t('history.empty')}
              </p>
            </div>
          ) : null}

          {(noticesQuery.data ?? []).map((notice) => {
            const read = readsById.get(notice.id)
            return (
              <NoticeCard
                key={notice.id}
                notice={notice}
                locale={locale}
                highlighted={highlightedId === notice.id}
                read={Boolean(read?.read_at)}
                dismissed={Boolean(read?.dismissed_at)}
              />
            )
          })}
        </div>
      </div>
    </main>
  )
}
