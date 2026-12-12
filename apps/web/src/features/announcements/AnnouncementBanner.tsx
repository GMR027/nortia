import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Info, LoaderCircle, TriangleAlert } from 'lucide-react'
import { useLocale } from '@nortia/shared/i18n'
import { useAuth } from '../auth/AuthContext'
import {
  fetchActiveNotices,
  fetchAnnouncementReads,
  recordAnnouncementRead,
} from './api'
import { pickBannerNotice } from './severity'
import {
  ANNOUNCEMENTS_QUERY_KEY,
  ANNOUNCEMENT_READS_QUERY_KEY,
  noticeBody,
  noticeTitle,
  type AnnouncementRead,
  type NoticeSeverity,
} from './types'

const LOCAL_DISMISSED_KEY = 'nortia.announcements.dismissed'

function readLocalDismissed(): Set<string> {
  if (typeof window === 'undefined') return new Set()
  try {
    const parsed = JSON.parse(
      window.localStorage.getItem(LOCAL_DISMISSED_KEY) ?? '[]',
    )
    return new Set(
      Array.isArray(parsed)
        ? parsed.filter((value): value is string => typeof value === 'string')
        : [],
    )
  } catch {
    return new Set()
  }
}

function writeLocalDismissed(ids: Set<string>) {
  try {
    window.localStorage.setItem(LOCAL_DISMISSED_KEY, JSON.stringify([...ids]))
  } catch {
    // Si el navegador bloquea el almacenamiento, el descarte dura la sesión.
  }
}

const SEVERITY_STYLES: Record<
  NoticeSeverity,
  { container: string; text: string; icon: typeof Info }
> = {
  critical: {
    container: 'border-danger/50 bg-danger/10',
    text: 'text-danger',
    icon: TriangleAlert,
  },
  warning: {
    container: 'border-warning/50 bg-warning/10',
    text: 'text-warning',
    icon: TriangleAlert,
  },
  info: {
    container: 'border-mercedes-blue-gray/50 bg-mercedes-blue-gray/10',
    text: 'text-mercedes-blue-gray-soft',
    icon: Info,
  },
}

export function AnnouncementBanner({ className = '' }: { className?: string }) {
  const { t } = useTranslation('announcements')
  const { locale } = useLocale()
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [localDismissed, setLocalDismissed] = useState(readLocalDismissed)
  const [busy, setBusy] = useState(false)

  const noticesQuery = useQuery({
    queryKey: [ANNOUNCEMENTS_QUERY_KEY, 'active'],
    queryFn: fetchActiveNotices,
    staleTime: 15_000,
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
  })

  const readsQuery = useQuery({
    queryKey: [ANNOUNCEMENT_READS_QUERY_KEY, user?.id],
    queryFn: () => fetchAnnouncementReads(user!.id),
    enabled: Boolean(user?.id),
    staleTime: 15_000,
  })

  const reads = useMemo(() => readsQuery.data ?? [], [readsQuery.data])
  const readsById = useMemo(
    () => new Map(reads.map((read) => [read.announcement_id, read])),
    [reads],
  )
  const banner = useMemo(
    () =>
      pickBannerNotice(
        noticesQuery.data ?? [],
        reads,
        localDismissed,
      ),
    [localDismissed, noticesQuery.data, reads],
  )

  if (noticesQuery.isLoading || (user && readsQuery.isLoading)) return null
  if (!banner) return null

  const style = SEVERITY_STYLES[banner.severity] ?? SEVERITY_STYLES.info
  const Icon = style.icon

  const updateReadCache = (row: AnnouncementRead) => {
    if (!user) return
    queryClient.setQueryData<AnnouncementRead[]>(
      [ANNOUNCEMENT_READS_QUERY_KEY, user.id],
      (current) => [
        row,
        ...(current ?? []).filter(
          (item) => item.announcement_id !== row.announcement_id,
        ),
      ],
    )
  }

  const handleDismiss = async () => {
    setBusy(true)
    try {
      if (user) {
        const row = await recordAnnouncementRead(
          user.id,
          banner.id,
          readsById.get(banner.id),
          'dismiss',
        )
        updateReadCache(row)
      } else {
        const next = new Set(localDismissed)
        next.add(banner.id)
        setLocalDismissed(next)
        writeLocalDismissed(next)
      }
    } catch {
      // El aviso sigue visible; no mostramos un error técnico encima del mapa.
    } finally {
      setBusy(false)
    }
  }

  const handleViewMore = async () => {
    setBusy(true)
    try {
      if (user) {
        const row = await recordAnnouncementRead(
          user.id,
          banner.id,
          readsById.get(banner.id),
          'read',
        )
        updateReadCache(row)
      }
    } finally {
      setBusy(false)
      navigate(`/announcements#${banner.id}`)
    }
  }

  return (
    <section
      role="status"
      aria-label={t('banner.label')}
      className={`rounded-xl border px-3 py-2.5 ${style.container} ${className}`}
    >
      <div className="flex items-start gap-2.5">
        <Icon
          aria-hidden="true"
          size={18}
          className={`mt-0.5 shrink-0 ${style.text}`}
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span
              className={`text-[0.7rem] font-bold uppercase tracking-[0.14em] ${style.text}`}
            >
              {t(`banner.severity.${banner.severity}`)}
            </span>
            <h2 className="text-base font-semibold leading-snug text-map-text">
              {noticeTitle(banner, locale)}
            </h2>
          </div>
          <p className="mt-1 line-clamp-2 text-sm leading-snug text-map-muted">
            {noticeBody(banner, locale)}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleViewMore()}
              disabled={busy}
              className="inline-flex min-h-11 items-center rounded-lg bg-mercedes-accent px-3 text-sm font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60"
            >
              {t('banner.viewMore')}
            </button>
            <button
              type="button"
              onClick={() => void handleDismiss()}
              disabled={busy}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-map-border bg-map-primary/40 px-3 text-sm font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy ? (
                <LoaderCircle
                  aria-hidden="true"
                  size={14}
                  className="animate-spin"
                />
              ) : null}
              {t('banner.dismiss')}
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}
