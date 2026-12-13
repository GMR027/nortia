import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  Clock3,
  FileUp,
  MapPin,
  Mountain,
  Navigation,
  RefreshCw,
  Trash2,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocale } from '@nortia/shared/i18n'
import { ConfirmDialog } from '../places/ConfirmDialog'
import { useOfflinePlaces } from '../places/OfflinePlacesContext'
import { SyncIndicator } from '../sync/SyncIndicator'
import { formatDistance, formatDuration } from '../routing/format'
import { deleteServerTrack, TRACKS_QUERY_KEY, useTracks } from './api'
import type { LocalTrack, ServerTrack } from './types'

const primaryButtonClass =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

const secondaryButtonClass =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-map-border bg-map-primary px-3 text-sm font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

function trackDate(value: string, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(value))
  } catch {
    return value
  }
}

function trackStats(track: LocalTrack | ServerTrack, locale: string) {
  const distance = 'distanceM' in track ? track.distanceM : track.distance_m
  const duration = 'durationS' in track ? track.durationS : track.duration_s
  const ascent = 'ascentM' in track ? track.ascentM : track.ascent_m
  const startedAt = 'startedAt' in track ? track.startedAt : track.started_at
  const distanceFormat = formatDistance(distance ?? 0)
  const durationFormat = formatDuration(duration ?? 0)

  return {
    distance: `${distanceFormat.value} ${distanceFormat.unit}`,
    duration:
      durationFormat.hours > 0
        ? `${durationFormat.hours} h ${durationFormat.minutes} min`
        : `${durationFormat.minutes} min`,
    ascent: `${Math.round(ascent ?? 0)} m`,
    date: trackDate(startedAt, locale),
  }
}

function TrackStats({ track }: { track: LocalTrack | ServerTrack }) {
  const { t } = useTranslation('tracks')
  const { locale } = useLocale()
  const stats = trackStats(track, locale)

  return (
    <div className="mt-2 flex flex-wrap gap-3 text-sm text-map-muted">
      <span className="inline-flex items-center gap-1">
        <MapPin aria-hidden="true" size={15} />
        {stats.distance}
      </span>
      <span className="inline-flex items-center gap-1">
        <Clock3 aria-hidden="true" size={15} />
        {stats.duration}
      </span>
      <span className="inline-flex items-center gap-1">
        <Mountain aria-hidden="true" size={15} />
        {t('ascent')} {stats.ascent}
      </span>
    </div>
  )
}

function TrackCardMeta({
  track,
}: {
  track: LocalTrack | ServerTrack
}) {
  const { t } = useTranslation('tracks')
  const { locale } = useLocale()
  const stats = trackStats(track, locale)

  return (
    <p className="mt-1 text-sm text-map-muted">
      {t(`mode${track.mode.charAt(0).toUpperCase()}${track.mode.slice(1)}`)} ·{' '}
      {stats.date}
    </p>
  )
}

export function TracksPage() {
  const { t } = useTranslation(['tracks', 'auth', 'common'])
  const queryClient = useQueryClient()
  const {
    tracks: localTracks,
    syncing,
    syncNow,
    removeLocalTrack,
  } = useOfflinePlaces()
  const tracksQuery = useTracks()
  const [error, setError] = useState<string | null>(null)
  const [toDelete, setToDelete] = useState<{
    kind: 'local' | 'server'
    id: string
    name: string
  } | null>(null)
  const [deleting, setDeleting] = useState(false)

  const serverTracks = (tracksQuery.data ?? []).filter(
    (track) => !localTracks.some((local) => local.id === track.id),
  )

  const handleDelete = async () => {
    if (!toDelete) return
    setDeleting(true)
    setError(null)

    try {
      if (toDelete.kind === 'local') {
        await removeLocalTrack(toDelete.id)
      } else {
        await deleteServerTrack(toDelete.id)
        await queryClient.invalidateQueries({ queryKey: [TRACKS_QUERY_KEY] })
      }
      setToDelete(null)
    } catch {
      setError(t('tracks:locationUnavailable'))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <main className="min-h-dvh bg-map-primary px-4 py-6 text-map-text sm:px-6">
      <div className="mx-auto w-full max-w-4xl">
        <Link
          to="/map"
          className="inline-block text-base text-map-muted underline decoration-map-muted/40 underline-offset-4 transition-colors hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {t('tracks:backToMap')}
        </Link>

        <header className="mt-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-base font-semibold uppercase tracking-[0.18em] text-mercedes-accent">
              Nortia
            </p>
            <h1 className="mt-2 text-title font-semibold leading-tight sm:text-headline">
              {t('tracks:title')}
            </h1>
            <p className="mt-2 text-body leading-relaxed text-map-muted">
              {t('tracks:subtitle')}
            </p>
          </div>
          <SyncIndicator />
        </header>

        {error ? (
          <p
            role="alert"
            className="mt-5 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-base text-danger"
          >
            {error}
          </p>
        ) : null}

        <div className="mt-6 flex flex-wrap gap-3">
          <Link to="/tracks/record" className={primaryButtonClass}>
            <Navigation aria-hidden="true" size={19} />
            {t('tracks:recordTitle')}
          </Link>
          <Link to="/tracks/import" className={secondaryButtonClass}>
            <FileUp aria-hidden="true" size={18} />
            {t('tracks:importTitle')}
          </Link>
        </div>

        {localTracks.length ? (
          <section className="mt-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-title font-semibold">
                  {t('tracks:localTitle')}
                </h2>
                <p className="mt-1 text-base text-map-muted">
                  {t('tracks:localBody')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void syncNow()}
                disabled={syncing || !navigator.onLine}
                className={secondaryButtonClass}
              >
                <RefreshCw
                  aria-hidden="true"
                  size={16}
                  className={syncing ? 'animate-spin' : ''}
                />
                {syncing ? t('tracks:syncing') : t('tracks:retry')}
              </button>
            </div>

            <div className="mt-3 grid gap-3">
              {localTracks.map((track) => (
                <article
                  key={track.id}
                  className="rounded-xl border border-warning/40 bg-map-elevated p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        to={`/tracks/${track.id}`}
                        className="block rounded-sm text-body font-semibold underline decoration-transparent underline-offset-4 transition-colors hover:decoration-mercedes-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                      >
                        {track.name}
                      </Link>
                      <TrackCardMeta track={track} />
                    </div>
                    <span className="rounded-full border border-warning/50 bg-warning/10 px-2 py-0.5 text-xs font-semibold text-warning">
                      {track.status === 'failed'
                        ? t('tracks:failed')
                        : track.status === 'syncing'
                          ? t('tracks:syncing')
                          : t('tracks:pending')}
                    </span>
                  </div>
                  <Link
                    to={`/tracks/${track.id}`}
                    className="mt-1 block rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    <TrackStats track={track} />
                  </Link>
                  <button
                    type="button"
                    onClick={() =>
                      setToDelete({
                        kind: 'local',
                        id: track.id,
                        name: track.name,
                      })
                    }
                    className="mt-3 inline-flex min-h-11 items-center gap-1 rounded-lg border border-map-border px-3 text-sm font-semibold text-map-muted hover:border-danger/60 hover:text-danger focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    <Trash2 aria-hidden="true" size={16} />
                    {t('tracks:delete')}
                  </button>
                </article>
              ))}
            </div>
          </section>
        ) : null}

        <section className="mt-6">
          <h2 className="text-title font-semibold">{t('tracks:serverTitle')}</h2>
          <p className="mt-1 text-base text-map-muted">
            {t('tracks:serverBody')}
          </p>

          {serverTracks.length ? (
            <div className="mt-3 grid gap-3">
              {serverTracks.map((track) => (
                <article
                  key={track.id}
                  className="rounded-xl border border-map-border bg-map-elevated p-4 transition-colors hover:border-mercedes-blue-gray"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        to={`/tracks/${track.id}`}
                        className="block rounded-sm text-body font-semibold underline decoration-transparent underline-offset-4 transition-colors hover:decoration-mercedes-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                      >
                        {track.name || t('tracks:title')}
                      </Link>
                      <TrackCardMeta track={track} />
                    </div>
                    <span className="rounded-full border border-success/40 bg-success/10 px-2 py-0.5 text-xs font-semibold text-success">
                      {t('tracks:synced')}
                    </span>
                  </div>
                  <Link
                    to={`/tracks/${track.id}`}
                    className="mt-1 block rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    <TrackStats track={track} />
                  </Link>
                  <button
                    type="button"
                    onClick={() =>
                      setToDelete({
                        kind: 'server',
                        id: track.id,
                        name: track.name || t('tracks:title'),
                      })
                    }
                    className="mt-3 inline-flex min-h-11 items-center gap-1 rounded-lg border border-map-border px-3 text-sm font-semibold text-map-muted hover:border-danger/60 hover:text-danger focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    <Trash2 aria-hidden="true" size={16} />
                    {t('tracks:delete')}
                  </button>
                </article>
              ))}
            </div>
          ) : (
            <p className="mt-3 rounded-xl border border-map-border bg-map-elevated px-4 py-3 text-base text-map-muted">
              {t('tracks:noTracks')}
            </p>
          )}
        </section>
      </div>

      {toDelete ? (
        <ConfirmDialog
          title={t('tracks:deleteTitle')}
          body={t('tracks:deleteBody')}
          confirmLabel={t('tracks:deleteConfirm')}
          cancelLabel={t('common:cancel')}
          busy={deleting}
          onConfirm={() => void handleDelete()}
          onClose={() => setToDelete(null)}
        />
      ) : null}
    </main>
  )
}
