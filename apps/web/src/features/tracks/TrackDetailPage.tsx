import { lazy, Suspense, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  ArrowLeft,
  Clock3,
  Download,
  MapPin,
  MapPinned,
  Mountain,
  Navigation,
  Route,
  TrendingUp,
} from 'lucide-react'
import { useLocale } from '@nortia/shared/i18n'
import { FullPageLoading } from '../../components/FullPageLoading'
import { BrandLogo } from '../../components/BrandLogo'
import { useOfflinePlaces } from '../places/OfflinePlacesContext'
import { formatDistance, formatDuration } from '../routing/format'
import { useTracks } from './api'
import {
  GpxError,
  downloadGpx,
  exportGpx,
  gpxFileName,
} from './gpx'
import {
  parseElevationProfile,
  parseWaypoints,
  trackPointsFromTrack,
  trackRouteStops,
} from './trackGeometry'
import { TrackPolyline } from './TrackPolyline'
import type { TrackElevationPoint, TrackMode } from './types'

const ElevationChart = lazy(() => import('./ElevationChart'))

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

export function TrackDetailPage() {
  const { t } = useTranslation(['tracks', 'common', 'auth'])
  const { locale } = useLocale()
  const { id } = useParams()
  const navigate = useNavigate()
  const { tracks: localTracks, loaded } = useOfflinePlaces()
  const tracksQuery = useTracks()

  const local = localTracks.find((track) => track.id === id)
  const server = (tracksQuery.data ?? []).find((track) => track.id === id)
  const track = local ?? server
  const [exportError, setExportError] = useState<string | null>(null)

  const profile: TrackElevationPoint[] = useMemo(() => {
    if (local) return local.elevationProfile ?? []
    return parseElevationProfile(server?.elevation_profile)
  }, [local, server])

  const waypoints = useMemo(() => {
    if (local) return parseWaypoints(local.waypoints)
    return parseWaypoints(server?.waypoints)
  }, [local, server])

  const canRoute = useMemo(
    () => Boolean(track && trackRouteStops(track)),
    [track],
  )
  const canShowOnMap = useMemo(
    () => Boolean(track && trackPointsFromTrack(track).length >= 2),
    [track],
  )

  if (!track && (tracksQuery.isLoading || !loaded)) {
    return <FullPageLoading />
  }

  if (!track) {
    return (
      <main className="min-h-dvh bg-map-primary px-4 py-6 text-map-text sm:px-6">
        <div className="mx-auto w-full max-w-3xl">
          <Link
            to="/tracks"
            className="inline-flex min-h-11 items-center gap-2 text-base text-map-muted underline decoration-map-muted/40 underline-offset-4 hover:text-map-text"
          >
            <ArrowLeft aria-hidden="true" size={18} />
            {t('tracks:backToTracks')}
          </Link>
          <p className="mt-6 rounded-xl border border-map-border bg-map-elevated px-4 py-3 text-base text-map-muted">
            {t('tracks:notFound')}
          </p>
        </div>
      </main>
    )
  }

  const name = track.name || t('tracks:title')
  const mode = track.mode
  const startedAt =
    'startedAt' in track ? track.startedAt : track.started_at
  const distance =
    ('distanceM' in track ? track.distanceM : track.distance_m) ?? 0
  const duration =
    ('durationS' in track ? track.durationS : track.duration_s) ?? 0
  const ascent =
    ('ascentM' in track ? track.ascentM : track.ascent_m) ?? 0
  const distanceFormat = formatDistance(distance)
  const durationFormat = formatDuration(duration)
  const status = local
    ? local.status === 'failed'
      ? t('tracks:failed')
      : local.status === 'syncing'
        ? t('tracks:syncing')
        : t('tracks:pending')
    : t('tracks:synced')
  const hasElevation = profile.some((point) => point.ele !== null)
  const endedAt =
    'endedAt' in track ? track.endedAt : track.ended_at

  const handleExportGpx = () => {
    setExportError(null)

    try {
      const content = exportGpx({
        name,
        mode,
        startedAt,
        endedAt,
        distanceM: distance,
        durationS: duration,
        elevationProfile: profile,
        waypoints,
      })
      downloadGpx(content, gpxFileName(name))
    } catch (error) {
      setExportError(
        error instanceof GpxError && error.code === 'gpxNoPoints'
          ? 'gpxExportNoData'
          : 'gpxExportError',
      )
    }
  }

  return (
    <main className="min-h-dvh bg-map-primary px-4 py-6 text-map-text sm:px-6">
      <div className="mx-auto w-full max-w-4xl" data-testid="track-detail">
        <Link
          to="/tracks"
          className="inline-flex min-h-11 items-center gap-2 text-base text-map-muted underline decoration-map-muted/40 underline-offset-4 transition-colors hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <ArrowLeft aria-hidden="true" size={18} />
          {t('tracks:backToTracks')}
        </Link>

        <header className="mt-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <BrandLogo size={28} />
            <h1 className="mt-2 text-title font-semibold leading-tight sm:text-headline">
              {name}
            </h1>
            <p className="mt-2 text-body text-map-muted">
              {t(`tracks:${modeKey(mode)}`)} ·{' '}
              {trackDate(startedAt, locale)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canRoute ? (
              <button
                type="button"
                data-testid="use-track-route"
                onClick={() =>
                  navigate(`/map?routeTrack=${encodeURIComponent(track.id)}`)
                }
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-map-border bg-map-primary px-3 text-sm font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <Route aria-hidden="true" size={17} />
                {t('tracks:useAsRoute')}
              </button>
            ) : null}
            {canShowOnMap ? (
              <Link
                to={`/map?track=${encodeURIComponent(track.id)}`}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-map-border bg-map-primary px-3 text-sm font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <MapPinned aria-hidden="true" size={17} />
                {t('tracks:viewOnMap')}
              </Link>
            ) : null}
            <button
              type="button"
              data-testid="export-gpx"
              onClick={handleExportGpx}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-map-border bg-map-primary px-3 text-sm font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <Download aria-hidden="true" size={17} />
              {t('tracks:exportGpx')}
            </button>
            <span
              className={`rounded-full border px-3 py-1 text-sm font-semibold ${
                local
                  ? 'border-warning/50 bg-warning/10 text-warning'
                  : 'border-success/40 bg-success/10 text-success'
              }`}
            >
              {status}
            </span>
          </div>
        </header>

        {exportError ? (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-base leading-snug text-danger"
          >
            {t(`tracks:${exportError}`)}
          </p>
        ) : null}

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-map-border bg-map-elevated p-4 shadow-panel">
            <p className="flex items-center gap-2 text-sm text-map-muted">
              <MapPin aria-hidden="true" size={16} />
              {t('tracks:distance')}
            </p>
            <p className="mt-1 text-title font-semibold">
              {distanceFormat.value} {distanceFormat.unit}
            </p>
          </div>
          <div className="rounded-2xl border border-map-border bg-map-elevated p-4 shadow-panel">
            <p className="flex items-center gap-2 text-sm text-map-muted">
              <Clock3 aria-hidden="true" size={16} />
              {t('tracks:duration')}
            </p>
            <p className="mt-1 text-title font-semibold">
              {durationFormat.hours > 0
                ? `${durationFormat.hours} h ${durationFormat.minutes} min`
                : `${durationFormat.minutes} min`}
            </p>
          </div>
          <div className="rounded-2xl border border-map-border bg-map-elevated p-4 shadow-panel">
            <p className="flex items-center gap-2 text-sm text-map-muted">
              <Mountain aria-hidden="true" size={16} />
              {t('tracks:ascent')}
            </p>
            <p className="mt-1 text-title font-semibold">
              +{Math.round(ascent)} m
            </p>
          </div>
        </div>

        <section className="mt-6 rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-title font-semibold">{t('tracks:routeTitle')}</h2>
              <p className="mt-1 text-sm text-map-muted">
                {t('tracks:routeBody')}
              </p>
            </div>
            <TrendingUp
              aria-hidden="true"
              size={22}
              className="text-mercedes-accent"
            />
          </div>

          {profile.length >= 2 ? (
            <div className="mt-4">
              <TrackPolyline profile={profile} />
            </div>
          ) : (
            <p className="mt-4 rounded-xl border border-map-border bg-map-primary px-4 py-6 text-center text-base text-map-muted">
              {t('tracks:noPath')}
            </p>
          )}
        </section>

        <section
          data-testid="track-waypoints"
          className="mt-6 rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-title font-semibold">
                {t('tracks:waypointsTitle')}
              </h2>
              <p className="mt-1 text-sm text-map-muted">
                {t('tracks:points')}: {waypoints.length}
              </p>
            </div>
            <MapPin
              aria-hidden="true"
              size={22}
              className="text-mercedes-accent"
            />
          </div>
          {waypoints.length > 0 ? (
            <ul className="mt-4 grid gap-2">
              {waypoints.map((waypoint, index) => {
                const label =
                  waypoint.label ||
                  t('tracks:waypointNumber', { number: index + 1 })
                const params = new URLSearchParams({
                  routeTo: `${waypoint.lat.toFixed(6)},${waypoint.lng.toFixed(6)}`,
                })
                if (waypoint.label) params.set('routeLabel', waypoint.label)
                return (
                  <li
                    key={`${waypoint.lat}-${waypoint.lng}-${index}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-map-border bg-map-primary px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-base font-semibold">
                        {label}
                      </p>
                      <p className="mt-0.5 text-sm text-map-muted">
                        {waypoint.lat.toFixed(5)}, {waypoint.lng.toFixed(5)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate(`/map?${params.toString()}`)}
                      className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-map-border bg-map-elevated px-3 text-sm font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                    >
                      <Navigation aria-hidden="true" size={16} />
                      {t('tracks:goToPoint')}
                    </button>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="mt-4 rounded-xl border border-map-border bg-map-primary px-4 py-6 text-center text-base text-map-muted">
              {t('tracks:waypointsEmpty')}
            </p>
          )}
        </section>

        <section className="mt-6 rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
          <h2 className="text-title font-semibold">{t('tracks:elevationChartTitle')}</h2>
          <p className="mt-1 text-sm text-map-muted">
            {t('tracks:elevationChartBody')}
          </p>
          <div className="mt-4">
            {hasElevation && profile.length >= 2 ? (
              <Suspense
                fallback={
                  <p className="py-8 text-center text-base text-map-muted">
                    {t('common:loading')}
                  </p>
                }
              >
                <ElevationChart profile={profile} />
              </Suspense>
            ) : (
              <p className="rounded-xl border border-map-border bg-map-primary px-4 py-6 text-center text-base text-map-muted">
                {t('tracks:elevationNoData')}
              </p>
            )}
          </div>
        </section>
      </div>
    </main>
  )
}
