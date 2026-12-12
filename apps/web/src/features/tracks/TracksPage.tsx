import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Clock3, MapPin, Navigation, RefreshCw, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocale } from '@nortia/shared/i18n'
import { ConfirmDialog } from '../places/ConfirmDialog'
import { useOfflinePlaces } from '../places/OfflinePlacesContext'
import { SyncIndicator } from '../sync/SyncIndicator'
import { formatDistance, formatDuration } from '../routing/format'
import { deleteServerTrack, TRACKS_QUERY_KEY, useTracks } from './api'
import { useTrackRecorder } from './useTrackRecorder'
import type { LocalTrack, ServerTrack, TrackMode } from './types'

const primaryButtonClass =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

const secondaryButtonClass =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-map-border bg-map-primary px-3 text-sm font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

function clock(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
}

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

function modeKey(mode: TrackMode): string {
  return `mode${mode.charAt(0).toUpperCase()}${mode.slice(1)}`
}

export function TracksPage() {
  const { t } = useTranslation(['tracks', 'auth', 'common'])
  const { locale } = useLocale()
  const queryClient = useQueryClient()
  const {
    tracks: localTracks,
    syncing,
    syncNow,
    saveTrack,
    removeLocalTrack,
  } = useOfflinePlaces()
  const tracksQuery = useTracks()
  const recorder = useTrackRecorder()
  const [name, setName] = useState('')
  const [mode, setMode] = useState<TrackMode>('walk')
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [toDelete, setToDelete] = useState<{
    kind: 'local' | 'server'
    id: string
    name: string
  } | null>(null)
  const [deleting, setDeleting] = useState(false)

  const serverTracks = tracksQuery.data ?? []
  const recorderError = recorder.error
    ? t(`tracks:location${recorder.error.charAt(0).toUpperCase()}${recorder.error.slice(1)}`)
    : null

  const handleStart = () => {
    setNotice(null)
    setError(null)
    if (!name.trim()) {
      setName(`Recorrido ${new Date().toLocaleDateString(locale)}`)
    }
    recorder.start()
  }

  const handleStop = async () => {
    setError(null)
    const recorded = recorder.stop()
    if (!recorded) {
      setError(t('tracks:needPoints'))
      return
    }

    try {
      await saveTrack(name, mode, recorded)
      setNotice(
        navigator.onLine ? t('tracks:savedOnline') : t('tracks:saved'),
      )
    } catch {
      setError(t('tracks:locationUnavailable'))
    }
  }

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

  const trackStats = (track: LocalTrack | ServerTrack) => {
    const distance = 'distanceM' in track ? track.distanceM : track.distance_m
    const duration = 'durationS' in track ? track.durationS : track.duration_s
    const startedAt = 'startedAt' in track ? track.startedAt : track.started_at
    const distanceFormat = formatDistance(distance ?? 0)
    const durationFormat = formatDuration(duration ?? 0)

    return {
      distance: `${distanceFormat.value} ${distanceFormat.unit}`,
      duration:
        durationFormat.hours > 0
          ? `${durationFormat.hours} h ${durationFormat.minutes} min`
          : `${durationFormat.minutes} min`,
      date: trackDate(startedAt, locale),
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

        {notice ? (
          <p
            role="status"
            className="mt-5 rounded-xl border border-success/40 bg-success/10 px-4 py-3 text-base text-success"
          >
            {notice}
          </p>
        ) : null}

        {error || recorderError ? (
          <p
            role="alert"
            className="mt-5 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-base text-danger"
          >
            {error ?? recorderError}
          </p>
        ) : null}

        <section className="mt-6 rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
          <h2 className="text-title font-semibold">{t('tracks:recordTitle')}</h2>
          <p className="mt-1 text-base leading-relaxed text-map-muted">
            {t('tracks:recordBody')}
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1">
              <span className="text-base font-semibold">{t('tracks:nameLabel')}</span>
              <input
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={t('tracks:namePlaceholder')}
                maxLength={80}
                disabled={recorder.recording}
                className="min-h-12 rounded-lg border border-map-border bg-map-primary px-3 text-base text-map-text placeholder:text-map-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-60"
              />
            </label>
            <label className="grid gap-1">
              <span className="text-base font-semibold">{t('tracks:modeLabel')}</span>
              <select
                value={mode}
                onChange={(event) => setMode(event.target.value as TrackMode)}
                disabled={recorder.recording}
                className="min-h-12 rounded-lg border border-map-border bg-map-primary px-3 text-base text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-60"
              >
                {(['walk', 'bike', 'car', 'truck', 'ebike'] as TrackMode[]).map(
                  (option) => (
                    <option key={option} value={option}>
                      {t(`tracks:${modeKey(option)}`)}
                    </option>
                  ),
                )}
              </select>
            </label>
          </div>

          {recorder.recording ? (
            <div className="mt-4 grid gap-2 rounded-xl border border-mercedes-accent/40 bg-mercedes-accent/10 p-4 sm:grid-cols-3">
              <div>
                <p className="text-sm text-map-muted">{t('tracks:distance')}</p>
                <p className="text-title font-semibold text-map-text">
                  {formatDistance(recorder.distanceM).value}{' '}
                  {formatDistance(recorder.distanceM).unit}
                </p>
              </div>
              <div>
                <p className="text-sm text-map-muted">{t('tracks:duration')}</p>
                <p className="text-title font-semibold text-map-text">
                  {clock(recorder.elapsedS)}
                </p>
              </div>
              <div>
                <p className="text-sm text-map-muted">{t('tracks:points')}</p>
                <p className="text-title font-semibold text-map-text">
                  {recorder.points.length}
                </p>
              </div>
            </div>
          ) : null}

          <div className="mt-4 flex flex-wrap gap-3">
            {!recorder.recording ? (
              <button
                type="button"
                onClick={handleStart}
                className={primaryButtonClass}
              >
                <Navigation aria-hidden="true" size={19} />
                {t('tracks:start')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleStop()}
                className={primaryButtonClass}
              >
                <MapPin aria-hidden="true" size={19} />
                {t('tracks:stop')}
              </button>
            )}
            {recorder.recording ? (
              <span className="inline-flex items-center gap-2 text-base font-semibold text-mercedes-accent">
                <RefreshCw aria-hidden="true" size={17} className="animate-spin" />
                {t('tracks:recording')}
              </span>
            ) : null}
          </div>
        </section>

        {localTracks.length ? (
          <section className="mt-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-title font-semibold">{t('tracks:localTitle')}</h2>
                <p className="mt-1 text-base text-map-muted">{t('tracks:localBody')}</p>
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
              {localTracks.map((track) => {
                const stats = trackStats(track)
                return (
                  <article
                    key={track.id}
                    className="rounded-xl border border-warning/40 bg-map-elevated p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-body font-semibold">{track.name}</h3>
                        <p className="mt-1 text-sm text-map-muted">
                          {t(`tracks:${modeKey(track.mode)}`)} · {stats.date}
                        </p>
                      </div>
                      <span className="rounded-full border border-warning/50 bg-warning/10 px-2 py-0.5 text-xs font-semibold text-warning">
                        {track.status === 'failed'
                          ? t('tracks:failed')
                          : track.status === 'syncing'
                            ? t('tracks:syncing')
                            : t('tracks:pending')}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-3 text-sm text-map-muted">
                      <span className="inline-flex items-center gap-1">
                        <MapPin aria-hidden="true" size={15} />
                        {stats.distance}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock3 aria-hidden="true" size={15} />
                        {stats.duration}
                      </span>
                    </div>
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
                )
              })}
            </div>
          </section>
        ) : null}

        <section className="mt-6">
          <h2 className="text-title font-semibold">{t('tracks:serverTitle')}</h2>
          <p className="mt-1 text-base text-map-muted">{t('tracks:serverBody')}</p>

          {serverTracks.length ? (
            <div className="mt-3 grid gap-3">
              {serverTracks.map((track) => {
                const stats = trackStats(track)
                return (
                  <article
                    key={track.id}
                    className="rounded-xl border border-map-border bg-map-elevated p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-body font-semibold">
                          {track.name || t('tracks:title')}
                        </h3>
                        <p className="mt-1 text-sm text-map-muted">
                          {t(`tracks:${modeKey(track.mode)}`)} · {stats.date}
                        </p>
                      </div>
                      <span className="rounded-full border border-success/40 bg-success/10 px-2 py-0.5 text-xs font-semibold text-success">
                        {t('tracks:synced')}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-3 text-sm text-map-muted">
                      <span className="inline-flex items-center gap-1">
                        <MapPin aria-hidden="true" size={15} />
                        {stats.distance}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock3 aria-hidden="true" size={15} />
                        {stats.duration}
                      </span>
                    </div>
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
                )
              })}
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
