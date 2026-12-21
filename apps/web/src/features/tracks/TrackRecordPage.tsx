import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  BookmarkPlus,
  Clock3,
  MapPin,
  Mountain,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  Square,
  Trash2,
  X,
} from 'lucide-react'
import { useLocale } from '@nortia/shared/i18n'
import { ConfirmDialog } from '../places/ConfirmDialog'
import { useOfflinePlaces } from '../places/OfflinePlacesContext'
import { BrandLogo } from '../../components/BrandLogo'
import { formatDistance } from '../routing/format'
import { TRACK_MODES } from './api'
import { useTrackRecorder } from './useTrackRecorder'
import { useWakeLock } from './useWakeLock'
import type { TrackDraft, TrackMode } from './types'

const KEEP_AWAKE_KEY = 'nortia.tracks.keepAwake'
const DRAFT_INTERVAL_MS = 5_000

const primaryButtonClass =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

const secondaryButtonClass =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-map-border bg-map-primary px-4 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

function clock(seconds: number): string {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const rest = seconds % 60

  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
  }

  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
}

function modeKey(mode: TrackMode): string {
  return `mode${mode.charAt(0).toUpperCase()}${mode.slice(1)}`
}

function readKeepAwake(): boolean {
  if (typeof window === 'undefined') return true
  try {
    return window.localStorage.getItem(KEEP_AWAKE_KEY) !== '0'
  } catch {
    return true
  }
}

export function TrackRecordPage() {
  const { t } = useTranslation(['tracks', 'common', 'auth'])
  const { locale } = useLocale()
  const navigate = useNavigate()
  const { saveTrack, saveTrackDraft, clearTrackDraft, trackDraft } =
    useOfflinePlaces()
  const recorder = useTrackRecorder()
  const [name, setName] = useState('')
  const [mode, setMode] = useState<TrackMode>('walk')
  const [keepAwake, setKeepAwake] = useState(readKeepAwake)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [waypointLabel, setWaypointLabel] = useState('')
  const [confirmDiscard, setConfirmDiscard] = useState<
    'active' | 'draft' | null
  >(null)
  const wakeState = useWakeLock(
    keepAwake,
    recorder.status === 'recording',
  )
  const active = recorder.status !== 'idle'

  useEffect(() => {
    try {
      window.localStorage.setItem(KEEP_AWAKE_KEY, keepAwake ? '1' : '0')
    } catch {
      // La preferencia dura lo que la pestaña.
    }
  }, [keepAwake])

  const pauseRecording = recorder.pause

  useEffect(() => {
    const onVisibility = () => {
      if (
        document.visibilityState === 'hidden' &&
        recorder.status === 'recording'
      ) {
        pauseRecording()
        setNotice(t('tracks:pausedHidden'))
      }
    }

    document.addEventListener('visibilitychange', onVisibility)
    return () =>
      document.removeEventListener('visibilitychange', onVisibility)
  }, [pauseRecording, recorder.status, t])

  // Borrador recuperable: se guarda cada pocos segundos y al pausar, marcar
  // puntos o salir de la pantalla.
  const draftSnapshotRef = useRef<Omit<TrackDraft, 'userId' | 'updatedAt'> | null>(
    null,
  )
  const suppressPersistRef = useRef(false)
  draftSnapshotRef.current =
    active && recorder.startedAt
      ? {
          name,
          mode,
          status: recorder.paused ? 'paused' : 'recording',
          startedAt: recorder.startedAt,
          elapsedS: recorder.elapsedS,
          distanceM: recorder.distanceM,
          points: recorder.points,
          elevationProfile: recorder.profile,
          waypoints: recorder.waypoints,
        }
      : null

  useEffect(() => {
    if (!active) return

    const persist = () => {
      if (suppressPersistRef.current) return
      const snapshot = draftSnapshotRef.current
      if (snapshot && snapshot.points.length > 0) {
        void saveTrackDraft(snapshot)
      }
    }

    persist()
    const timer = window.setInterval(persist, DRAFT_INTERVAL_MS)
    const onHidden = () => {
      if (document.visibilityState === 'hidden') persist()
    }
    document.addEventListener('visibilitychange', onHidden)

    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onHidden)
      persist()
    }
  }, [active, saveTrackDraft])

  useEffect(() => {
    if (!active || suppressPersistRef.current) return
    const snapshot = draftSnapshotRef.current
    if (snapshot && snapshot.points.length > 0) {
      void saveTrackDraft(snapshot)
    }
  }, [active, recorder.status, recorder.waypoints, saveTrackDraft])

  useEffect(() => {
    if (trackDraft) {
      setName((current) => current || trackDraft.name)
      setMode(trackDraft.mode)
    }
  }, [trackDraft])

  const start = () => {
    setError(null)
    setNotice(null)
    suppressPersistRef.current = false
    if (trackDraft) void clearTrackDraft()
    if (!name.trim()) {
      setName(
        `${t('tracks:defaultName')} ${new Date().toLocaleDateString(locale)}`,
      )
    }
    recorder.start()
  }

  const restoreDraft = () => {
    if (!trackDraft) return
    suppressPersistRef.current = false
    setError(null)
    setNotice(t('tracks:draftRestored'))
    setName(trackDraft.name)
    setMode(trackDraft.mode)
    recorder.restoreDraft(trackDraft)
  }

  const stop = async () => {
    setError(null)
    setNotice(null)
    const snapshot = draftSnapshotRef.current
    suppressPersistRef.current = true
    const recorded = recorder.stop()

    if (!recorded) {
      if (snapshot && snapshot.points.length > 0) {
        await saveTrackDraft(snapshot)
      }
      setError(t('tracks:needPoints'))
      return
    }

    setSaving(true)

    try {
      await saveTrack(name, mode, recorded)
      navigate('/tracks', { replace: true })
    } catch {
      if (snapshot && snapshot.points.length > 0) {
        await saveTrackDraft(snapshot)
      }
      setError(t('tracks:locationUnavailable'))
    } finally {
      setSaving(false)
    }
  }

  const markPoint = () => {
    setError(null)
    const waypoint = recorder.markWaypoint(waypointLabel)
    if (!waypoint) {
      setNotice(t('tracks:waypointNeedsFix'))
      return
    }
    setWaypointLabel('')
    setNotice(t('tracks:pointMarked'))
  }

  const discardActive = () => {
    suppressPersistRef.current = true
    recorder.cancel()
    void clearTrackDraft()
    setNotice(null)
    setError(null)
    setConfirmDiscard(null)
  }

  const discardDraft = () => {
    void clearTrackDraft()
    setNotice(null)
    setError(null)
    setConfirmDiscard(null)
  }

  const recorderError = recorder.error
    ? t(
        `tracks:location${recorder.error.charAt(0).toUpperCase()}${recorder.error.slice(1)}`,
      )
    : null

  const wakeMessage = !keepAwake
    ? t('tracks:wakeOff')
    : wakeState === 'unsupported'
      ? t('tracks:wakeUnsupported')
      : wakeState === 'error'
        ? t('tracks:wakeError')
        : t('tracks:wakeOn')

  return (
    <main className="min-h-dvh bg-map-primary px-4 py-6 text-map-text sm:px-6">
      <div className="mx-auto w-full max-w-3xl">
        <Link
          to="/tracks"
          className="inline-block text-base text-map-muted underline decoration-map-muted/40 underline-offset-4 transition-colors hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {t('tracks:backToTracks')}
        </Link>

        <header className="mt-4">
          <BrandLogo size={28} />
          <h1 className="mt-2 text-title font-semibold leading-tight sm:text-headline">
            {t('tracks:recordPageTitle')}
          </h1>
          <p className="mt-2 text-body leading-relaxed text-map-muted">
            {t('tracks:recordPageSubtitle')}
          </p>
        </header>

        <div className="mt-6 grid gap-5">
          {error ? (
            <p
              role="alert"
              className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-base leading-snug text-danger"
            >
              {error}
            </p>
          ) : null}
          {recorderError ? (
            <p
              role="alert"
              className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-base leading-snug text-danger"
            >
              {recorderError}
            </p>
          ) : null}
          {notice ? (
            <p
              role="status"
              className="rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 text-base leading-snug text-warning"
            >
              {notice}
            </p>
          ) : null}

          {!active && trackDraft ? (
            <section
              data-testid="track-draft-card"
              className="rounded-2xl border border-warning/40 bg-map-elevated p-5 shadow-panel sm:p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-title font-semibold">
                    {t('tracks:draftTitle')}
                  </h2>
                  <p className="mt-1 text-base leading-relaxed text-map-muted">
                    {t('tracks:draftBody')}
                  </p>
                </div>
                <RotateCcw
                  aria-hidden="true"
                  size={22}
                  className="text-warning"
                />
              </div>
              <p className="mt-3 text-base font-semibold">
                {trackDraft.name || t('tracks:defaultName')}
              </p>
              <p className="mt-1 text-sm text-map-muted">
                {t(`tracks:${modeKey(trackDraft.mode)}`)} ·{' '}
                {formatDistance(trackDraft.distanceM).value}{' '}
                {formatDistance(trackDraft.distanceM).unit} ·{' '}
                {clock(trackDraft.elapsedS)} · {t('tracks:points')}:{' '}
                {trackDraft.points.length}
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={restoreDraft}
                  className={primaryButtonClass}
                >
                  <RotateCcw aria-hidden="true" size={18} />
                  {t('tracks:restoreDraft')}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDiscard('draft')}
                  className={secondaryButtonClass}
                >
                  <Trash2 aria-hidden="true" size={18} />
                  {t('tracks:discardDraft')}
                </button>
              </div>
            </section>
          ) : null}

          {!active ? (
            <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
              <h2 className="text-title font-semibold">
                {t('tracks:beforeStartTitle')}
              </h2>
              <p className="mt-1 text-base leading-relaxed text-map-muted">
                {t('tracks:recordBody')}
              </p>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1">
                  <span className="text-base font-semibold">
                    {t('tracks:nameLabel')}
                  </span>
                  <input
                    type="text"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder={t('tracks:namePlaceholder')}
                    maxLength={80}
                    className="min-h-12 rounded-lg border border-map-border bg-map-primary px-3 text-base text-map-text placeholder:text-map-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  />
                </label>

                <label className="grid gap-1">
                  <span className="text-base font-semibold">
                    {t('tracks:modeLabel')}
                  </span>
                  <select
                    value={mode}
                    onChange={(event) =>
                      setMode(event.target.value as TrackMode)
                    }
                    className="min-h-12 rounded-lg border border-map-border bg-map-primary px-3 text-base text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    {TRACK_MODES.map((option) => (
                      <option key={option} value={option}>
                        {t(`tracks:${modeKey(option)}`)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="mt-5 flex min-h-12 cursor-pointer items-start justify-between gap-4">
                <span>
                  <span className="block text-base font-semibold">
                    {t('tracks:keepAwakeTitle')}
                  </span>
                  <span className="mt-1 block text-sm leading-snug text-map-muted">
                    {t('tracks:keepAwakeBody')}
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={keepAwake}
                  onChange={(event) => setKeepAwake(event.target.checked)}
                  className="mt-1 size-6 shrink-0 accent-mercedes-accent"
                />
              </label>
              <p className="mt-2 text-sm leading-snug text-map-muted">
                {wakeMessage}
              </p>

              <button
                type="button"
                onClick={start}
                className={`${primaryButtonClass} mt-5 w-full sm:w-auto`}
              >
                <Navigation aria-hidden="true" size={19} />
                {t('tracks:start')}
              </button>
            </section>
          ) : (
            <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-title font-semibold">
                    {name || t('tracks:recordPageTitle')}
                  </h2>
                  <p className="mt-1 text-base text-map-muted">
                    {t(`tracks:${modeKey(mode)}`)} ·{' '}
                    {recorder.gpsMode === 'high'
                      ? t('tracks:gpsHigh')
                      : t('tracks:gpsLow')}
                  </p>
                </div>
                <span
                  className={`rounded-full border px-3 py-1 text-sm font-semibold ${
                    recorder.paused
                      ? 'border-warning/50 bg-warning/10 text-warning'
                      : 'border-success/50 bg-success/10 text-success'
                  }`}
                >
                  {recorder.paused
                    ? t('tracks:paused')
                    : t('tracks:recording')}
                </span>
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-map-border bg-map-primary p-4">
                  <p className="flex items-center gap-2 text-sm text-map-muted">
                    <MapPin aria-hidden="true" size={16} />
                    {t('tracks:distance')}
                  </p>
                  <p className="mt-1 text-title font-semibold">
                    {formatDistance(recorder.distanceM).value}{' '}
                    {formatDistance(recorder.distanceM).unit}
                  </p>
                </div>
                <div className="rounded-xl border border-map-border bg-map-primary p-4">
                  <p className="flex items-center gap-2 text-sm text-map-muted">
                    <Clock3 aria-hidden="true" size={16} />
                    {t('tracks:duration')}
                  </p>
                  <p className="mt-1 text-title font-semibold">
                    {clock(recorder.elapsedS)}
                  </p>
                </div>
                <div className="rounded-xl border border-map-border bg-map-primary p-4">
                  <p className="flex items-center gap-2 text-sm text-map-muted">
                    <Mountain aria-hidden="true" size={16} />
                    {t('tracks:elevation')}
                  </p>
                  <p className="mt-1 text-title font-semibold">
                    {recorder.currentElevation === null
                      ? t('tracks:elevationUnavailable')
                      : `${Math.round(recorder.currentElevation)} m`}
                  </p>
                  <p className="mt-1 text-sm text-map-muted">
                    {t('tracks:ascent')} +{Math.round(recorder.ascentM)} m
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-map-muted">
                  {t('tracks:points')}: {recorder.points.length}
                </p>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold">
                  <span>{t('tracks:keepAwakeShort')}</span>
                  <input
                    type="checkbox"
                    checked={keepAwake}
                    onChange={(event) => setKeepAwake(event.target.checked)}
                    className="size-5 accent-mercedes-accent"
                  />
                </label>
              </div>
              <p className="mt-1 text-sm leading-snug text-map-muted">
                {wakeMessage}
              </p>

              <div className="mt-5 rounded-xl border border-map-border bg-map-primary p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-semibold">
                    {t('tracks:waypointsTitle')}
                  </h3>
                  <span className="text-sm text-map-muted">
                    {recorder.waypoints.length}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap items-end gap-2">
                  <label className="min-w-[12rem] flex-1">
                    <span className="sr-only">
                      {t('tracks:pointLabel')}
                    </span>
                    <input
                      type="text"
                      value={waypointLabel}
                      onChange={(event) =>
                        setWaypointLabel(event.target.value.slice(0, 120))
                      }
                      placeholder={t('tracks:pointLabelPlaceholder')}
                      maxLength={120}
                      className="min-h-11 w-full rounded-lg border border-map-border bg-map-elevated px-3 text-base text-map-text placeholder:text-map-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={markPoint}
                    disabled={recorder.points.length === 0}
                    data-testid="mark-waypoint"
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-map-border bg-map-elevated px-3 text-sm font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <BookmarkPlus aria-hidden="true" size={17} />
                    {t('tracks:markPoint')}
                  </button>
                </div>
                {recorder.waypoints.length > 0 ? (
                  <ul className="mt-3 grid gap-2">
                    {recorder.waypoints.map((waypoint, index) => (
                      <li
                        key={`${waypoint.lat}-${waypoint.lng}-${index}`}
                        className="flex items-center justify-between gap-2 rounded-lg border border-map-border bg-map-elevated px-3 py-2"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">
                            {waypoint.label ||
                              t('tracks:waypointNumber', { number: index + 1 })}
                          </p>
                          <p className="text-xs text-map-muted">
                            {waypoint.lat.toFixed(5)},{' '}
                            {waypoint.lng.toFixed(5)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => recorder.removeWaypoint(index)}
                          aria-label={t('tracks:removePoint')}
                          title={t('tracks:removePoint')}
                          className="grid size-10 shrink-0 place-items-center rounded-lg text-map-muted transition-colors hover:text-danger focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                        >
                          <X aria-hidden="true" size={17} />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>

              <div className="mt-5 flex flex-wrap gap-3">
                {recorder.paused ? (
                  <button
                    type="button"
                    onClick={recorder.resume}
                    className={primaryButtonClass}
                  >
                    <Play aria-hidden="true" size={18} />
                    {t('tracks:resume')}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={recorder.pause}
                    className={secondaryButtonClass}
                  >
                    <Pause aria-hidden="true" size={18} />
                    {t('tracks:pause')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void stop()}
                  disabled={saving}
                  className={primaryButtonClass}
                >
                  <Square aria-hidden="true" size={17} />
                  {saving ? t('tracks:saving') : t('tracks:stop')}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDiscard('active')}
                  disabled={saving}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-danger/50 px-4 text-base font-semibold text-danger transition-colors hover:bg-danger/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Trash2 aria-hidden="true" size={17} />
                  {t('tracks:discardDraft')}
                </button>
              </div>
            </section>
          )}

          <p className="rounded-xl border border-map-border bg-map-elevated px-4 py-3 text-sm leading-snug text-map-muted">
            {t('tracks:batteryNote')}
          </p>
        </div>
      </div>

      {confirmDiscard ? (
        <ConfirmDialog
          title={t('tracks:discardTitle')}
          body={t('tracks:discardBody')}
          confirmLabel={t('tracks:discardConfirm')}
          cancelLabel={t('common:cancel')}
          onConfirm={
            confirmDiscard === 'active' ? discardActive : discardDraft
          }
          onClose={() => setConfirmDiscard(null)}
        />
      ) : null}
    </main>
  )
}
