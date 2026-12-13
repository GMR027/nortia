import { useRef, useState, type DragEvent } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  CheckCircle2,
  Clock3,
  FileUp,
  MapPin,
  Mountain,
  Upload,
} from 'lucide-react'
import { useOfflinePlaces } from '../places/OfflinePlacesContext'
import { formatDistance, formatDuration } from '../routing/format'
import { TRACK_MODES } from './api'
import { GpxError, parseGpx, type ImportedGpx } from './gpx'
import type { TrackMode } from './types'

const primaryButtonClass =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

const secondaryButtonClass =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-map-border bg-map-primary px-4 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

function modeKey(mode: TrackMode): string {
  return `mode${mode.charAt(0).toUpperCase()}${mode.slice(1)}`
}

function errorKey(error: unknown): string {
  if (error instanceof GpxError) return error.code
  return 'gpxInvalid'
}

export function TrackImportPage() {
  const { t } = useTranslation(['tracks', 'common'])
  const { saveTrack } = useOfflinePlaces()
  const inputRef = useRef<HTMLInputElement>(null)
  const [parsed, setParsed] = useState<ImportedGpx | null>(null)
  const [fileName, setFileName] = useState('')
  const [name, setName] = useState('')
  const [mode, setMode] = useState<TrackMode>('walk')
  const [dragActive, setDragActive] = useState(false)
  const [reading, setReading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedId, setSavedId] = useState<string | null>(null)

  const reset = () => {
    setParsed(null)
    setFileName('')
    setName('')
    setMode('walk')
    setSavedId(null)
    setError(null)
  }

  const handleFile = async (file: File | undefined) => {
    if (!file) return

    setError(null)
    setSavedId(null)

    if (!file.name.toLowerCase().endsWith('.gpx')) {
      setError('gpxFileType')
      return
    }

    setReading(true)

    try {
      const imported = parseGpx(await file.text(), file.name)
      setParsed(imported)
      setFileName(file.name)
      setName(imported.name)
      setMode(imported.mode)
    } catch (problem) {
      setParsed(null)
      setFileName('')
      setError(errorKey(problem))
    } finally {
      setReading(false)
    }
  }

  const handleDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault()
    setDragActive(false)
    void handleFile(event.dataTransfer.files?.[0])
  }

  const handleSave = async () => {
    if (!parsed || saving) return

    setSaving(true)
    setError(null)

    try {
      const local = await saveTrack(name, mode, parsed.recorded)
      setSavedId(local.id)
    } catch {
      setError('gpxSaveError')
    } finally {
      setSaving(false)
    }
  }

  if (savedId) {
    return (
      <main className="min-h-dvh bg-map-primary px-4 py-6 text-map-text sm:px-6">
        <div className="mx-auto w-full max-w-2xl">
          <section className="rounded-2xl border border-success/40 bg-map-elevated p-6 text-center shadow-panel sm:p-8">
            <span className="mx-auto grid size-14 place-items-center rounded-full bg-success/15 text-success">
              <CheckCircle2 aria-hidden="true" size={30} />
            </span>
            <h1 className="mt-4 text-title font-semibold">
              {t('tracks:gpxImportedTitle')}
            </h1>
            <p className="mt-2 text-base leading-relaxed text-map-muted">
              {t('tracks:gpxImportedBody')}
            </p>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <Link
                to={`/tracks/${savedId}`}
                className={primaryButtonClass}
              >
                {t('tracks:gpxViewTrack')}
              </Link>
              <Link to="/tracks" className={secondaryButtonClass}>
                {t('tracks:backToTracks')}
              </Link>
            </div>
          </section>
        </div>
      </main>
    )
  }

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
          <p className="text-base font-semibold uppercase tracking-[0.18em] text-mercedes-accent">
            Nortia
          </p>
          <h1 className="mt-2 text-title font-semibold leading-tight sm:text-headline">
            {t('tracks:importTitle')}
          </h1>
          <p className="mt-2 text-body leading-relaxed text-map-muted">
            {t('tracks:importSubtitle')}
          </p>
        </header>

        {error ? (
          <p
            role="alert"
            className="mt-5 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-base leading-snug text-danger"
          >
            {t(`tracks:${error}`)}
          </p>
        ) : null}

        <input
          ref={inputRef}
          type="file"
          accept=".gpx,application/gpx+xml,text/xml"
          aria-label={t('tracks:gpxFileLabel')}
          className="sr-only"
          onChange={(event) => {
            void handleFile(event.target.files?.[0])
            event.target.value = ''
          }}
        />

        {!parsed ? (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            onDragOver={(event) => {
              event.preventDefault()
              setDragActive(true)
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            disabled={reading}
            className={`mt-6 flex min-h-52 w-full flex-col items-center justify-center gap-3 rounded-2xl border border-dashed px-5 py-8 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60 ${
              dragActive
                ? 'border-mercedes-accent bg-mercedes-accent/10'
                : 'border-map-border bg-map-elevated hover:border-mercedes-blue-gray'
            }`}
          >
            <span className="grid size-14 place-items-center rounded-full bg-map-primary text-mercedes-accent">
              <FileUp aria-hidden="true" size={28} />
            </span>
            <span className="text-body font-semibold">
              {reading
                ? t('tracks:gpxReading')
                : dragActive
                  ? t('tracks:gpxDropActive')
                  : t('tracks:gpxDropTitle')}
            </span>
            <span className="text-sm leading-snug text-map-muted">
              {t('tracks:gpxDropBody')}
            </span>
          </button>
        ) : (
          <div className="mt-6 grid gap-5">
            <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-title font-semibold">
                    {t('tracks:gpxSummaryTitle')}
                  </h2>
                  <p className="mt-1 text-sm text-map-muted">{fileName}</p>
                </div>
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  disabled={reading || saving}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-map-border px-3 text-sm font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Upload aria-hidden="true" size={17} />
                  {t('tracks:gpxChangeFile')}
                </button>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1">
                  <span className="text-base font-semibold">
                    {t('tracks:nameLabel')}
                  </span>
                  <input
                    type="text"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    maxLength={80}
                    className="min-h-12 rounded-lg border border-map-border bg-map-primary px-3 text-base text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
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

              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-map-border bg-map-primary p-3">
                  <p className="flex items-center gap-1.5 text-sm text-map-muted">
                    <MapPin aria-hidden="true" size={15} />
                    {t('tracks:distance')}
                  </p>
                  <p className="mt-1 text-body font-semibold">
                    {formatDistance(parsed.recorded.distanceM).value}{' '}
                    {formatDistance(parsed.recorded.distanceM).unit}
                  </p>
                </div>
                <div className="rounded-xl border border-map-border bg-map-primary p-3">
                  <p className="flex items-center gap-1.5 text-sm text-map-muted">
                    <Clock3 aria-hidden="true" size={15} />
                    {t('tracks:duration')}
                  </p>
                  <p className="mt-1 text-body font-semibold">
                    {formatDuration(parsed.recorded.durationS).hours > 0
                      ? `${formatDuration(parsed.recorded.durationS).hours} h ${formatDuration(parsed.recorded.durationS).minutes} min`
                      : `${formatDuration(parsed.recorded.durationS).minutes} min`}
                  </p>
                </div>
                <div className="rounded-xl border border-map-border bg-map-primary p-3">
                  <p className="flex items-center gap-1.5 text-sm text-map-muted">
                    <Mountain aria-hidden="true" size={15} />
                    {t('tracks:ascent')}
                  </p>
                  <p className="mt-1 text-body font-semibold">
                    +{Math.round(parsed.recorded.ascentM)} m
                  </p>
                </div>
                <div className="rounded-xl border border-map-border bg-map-primary p-3">
                  <p className="text-sm text-map-muted">
                    {t('tracks:points')}
                  </p>
                  <p
                    className="mt-1 text-body font-semibold"
                    data-testid="gpx-point-count"
                  >
                    {parsed.pointCount}
                  </p>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => void handleSave()}
                  disabled={saving || !name.trim()}
                  className={primaryButtonClass}
                >
                  {saving ? t('tracks:saving') : t('tracks:gpxImportButton')}
                </button>
                <button
                  type="button"
                  onClick={reset}
                  disabled={saving}
                  className={secondaryButtonClass}
                >
                  {t('tracks:gpxCancel')}
                </button>
              </div>
            </section>
          </div>
        )}

        <p className="mt-4 text-sm leading-snug text-map-muted">
          {t('tracks:gpxLimitHint')}
        </p>
      </div>
    </main>
  )
}
