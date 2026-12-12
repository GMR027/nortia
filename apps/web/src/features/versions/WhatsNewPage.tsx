import { useEffect, useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { ArrowLeft, LoaderCircle, Megaphone, Sparkles } from 'lucide-react'
import { useLocale } from '@nortia/shared/i18n'
import { useAuth } from '../auth/AuthContext'
import { FormAlert } from '../auth/FormAlert'
import {
  fetchSeenVersions,
  fetchStableVersions,
  markVersionSeen,
} from './api'
import {
  VERSION_SEEN_QUERY_KEY,
  VERSIONS_QUERY_KEY,
  versionChangelog,
  type AppVersionRow,
  type SeenVersion,
} from './types'

function formatDate(value: string, locale: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(locale === 'en' ? 'en' : 'es', {
    dateStyle: 'medium',
  }).format(date)
}

function VersionCard({
  version,
  seen,
  highlighted,
  locale,
}: {
  version: AppVersionRow
  seen: boolean
  highlighted: boolean
  locale: string
}) {
  const { t } = useTranslation('announcements')
  const content = versionChangelog(version, locale)

  return (
    <article
      id={version.id}
      className={`scroll-mt-6 rounded-2xl border bg-map-elevated p-5 shadow-panel sm:p-6 ${
        highlighted
          ? 'border-mercedes-accent ring-1 ring-mercedes-accent/40'
          : 'border-map-border'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-title font-semibold leading-tight">
              v{version.version}
            </h2>
            {seen ? (
              <span className="rounded-full border border-success/40 bg-success/10 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-success">
                {t('whatsNew.seen')}
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-map-muted">
            {formatDate(version.released_at, locale)}
          </p>
        </div>
        <span className="inline-flex size-9 items-center justify-center rounded-full bg-map-surface text-mercedes-accent">
          <Sparkles aria-hidden="true" size={18} />
        </span>
      </div>

      {content ? (
        <div className="changelog mt-4">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
        </div>
      ) : (
        <p className="mt-4 text-base text-map-muted">
          {t('whatsNew.noDetails')}
        </p>
      )}
    </article>
  )
}

export function WhatsNewPage() {
  const { t } = useTranslation(['announcements', 'common', 'auth'])
  const { locale } = useLocale()
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [searchParams] = useSearchParams()
  const highlightedId = searchParams.get('version')

  const versionsQuery = useQuery({
    queryKey: [VERSIONS_QUERY_KEY, 'stable'],
    queryFn: fetchStableVersions,
    staleTime: 60_000,
  })

  const seenQuery = useQuery({
    queryKey: [VERSION_SEEN_QUERY_KEY, user?.id],
    queryFn: () => fetchSeenVersions(user!.id),
    enabled: Boolean(user?.id),
    staleTime: 30_000,
  })

  const versions = useMemo(
    () => versionsQuery.data ?? [],
    [versionsQuery.data],
  )
  const seen = useMemo(
    () => new Set((seenQuery.data ?? []).map((row) => row.version_id)),
    [seenQuery.data],
  )
  const latestId = versions[0]?.id ?? null
  const seenTarget =
    highlightedId && versions.some((version) => version.id === highlightedId)
      ? highlightedId
      : latestId

  useEffect(() => {
    if (!user?.id || !seenTarget) return
    void markVersionSeen(user.id, seenTarget)
      .then(() => {
        queryClient.setQueryData<SeenVersion[]>(
          [VERSION_SEEN_QUERY_KEY, user.id],
          (current) => {
            const row = {
              version_id: seenTarget,
              seen_at: new Date().toISOString(),
            }
            return [
              row,
              ...(current ?? []).filter(
                (item) => item.version_id !== seenTarget,
              ),
            ]
          },
        )
        void queryClient.invalidateQueries({
          queryKey: [VERSION_SEEN_QUERY_KEY, user.id],
          exact: true,
        })
      })
      .catch(() => undefined)
  }, [queryClient, seenTarget, user?.id])

  useEffect(() => {
    if (!highlightedId) return
    document
      .getElementById(highlightedId)
      ?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }, [highlightedId, versions.length])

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
            to="/announcements"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-map-border bg-map-primary px-3 text-sm font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <Megaphone aria-hidden="true" size={16} />
            {t('whatsNew.viewAnnouncements')}
          </Link>
        </div>

        <header className="mt-5">
          <p className="text-base font-semibold uppercase tracking-[0.18em] text-mercedes-accent">
            Nortia
          </p>
          <h1 className="mt-2 text-title font-semibold leading-tight sm:text-headline">
            {t('whatsNew.title')}
          </h1>
          <p className="mt-2 text-body leading-relaxed text-map-muted">
            {t('whatsNew.subtitle')}
          </p>
        </header>

        {!user ? (
          <p className="mt-5 rounded-xl border border-map-border bg-map-elevated px-4 py-3 text-base leading-relaxed text-map-muted">
            {t('whatsNew.guestNote')}{' '}
            <Link
              to="/login"
              className="font-semibold text-mercedes-accent underline decoration-mercedes-accent/40 underline-offset-4 hover:decoration-mercedes-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              {t('whatsNew.signIn')}
            </Link>
          </p>
        ) : null}

        <div className="mt-6 grid gap-4">
          {versionsQuery.isLoading ? (
            <div className="flex items-center gap-3 rounded-2xl border border-map-border bg-map-elevated p-5 text-map-muted">
              <LoaderCircle
                aria-hidden="true"
                size={20}
                className="animate-spin"
              />
              {t('common:loading')}
            </div>
          ) : null}

          {versionsQuery.error ? (
            <FormAlert message={t('whatsNew.loadError')} />
          ) : null}

          {!versionsQuery.isLoading &&
          !versionsQuery.error &&
          versions.length === 0 ? (
            <div className="rounded-2xl border border-map-border bg-map-elevated p-6 text-center">
              <span className="mx-auto inline-flex size-12 items-center justify-center rounded-full bg-map-surface text-map-muted">
                <Sparkles aria-hidden="true" size={22} />
              </span>
              <p className="mt-3 text-base text-map-muted">
                {t('whatsNew.empty')}
              </p>
            </div>
          ) : null}

          {versions.map((version) => (
            <VersionCard
              key={version.id}
              version={version}
              seen={seen.has(version.id)}
              highlighted={highlightedId === version.id}
              locale={locale}
            />
          ))}
        </div>
      </div>
    </main>
  )
}
