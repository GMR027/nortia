import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Footprints } from 'lucide-react'
import { useOfflinePlaces } from '../places/OfflinePlacesContext'
import { useTracks } from '../tracks/api'
import { trackPointsFromTrack } from '../tracks/trackGeometry'
import { formatDistance } from './format'
import { useRoutePlanner } from './RoutePlannerContext'

type PickerTrack = {
  id: string
  name: string
  mode: string
  startedAt: string
  distanceM: number
  source: Parameters<ReturnType<typeof useRoutePlanner>['openTrackRoute']>[0]
  hasGeometry: boolean
}

export function RouteTrackPicker() {
  const { t } = useTranslation(['routing', 'tracks'])
  const { tracks: localTracks } = useOfflinePlaces()
  const tracksQuery = useTracks()
  const { openTrackRoute } = useRoutePlanner()

  const tracks = useMemo<PickerTrack[]>(() => {
    const localIds = new Set(localTracks.map((track) => track.id))
    const items: PickerTrack[] = localTracks.map((track) => ({
      id: track.id,
      name: track.name,
      mode: track.mode,
      startedAt: track.startedAt,
      distanceM: track.distanceM,
      source: track,
      hasGeometry: trackPointsFromTrack(track).length >= 2,
    }))

    for (const track of tracksQuery.data ?? []) {
      if (localIds.has(track.id)) continue
      items.push({
        id: track.id,
        name: track.name || t('tracks:title', { ns: 'tracks' }),
        mode: track.mode,
        startedAt: track.started_at,
        distanceM: track.distance_m ?? 0,
        source: track,
        hasGeometry: trackPointsFromTrack(track).length >= 2,
      })
    }

    return items
      .filter((track) => track.hasGeometry)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      .slice(0, 5)
  }, [localTracks, t, tracksQuery.data])

  if (tracks.length === 0) return null

  return (
    <section
      data-testid="route-track-picker"
      className="mt-5 rounded-xl border border-map-border bg-map-primary p-3"
    >
      <h3 className="flex items-center gap-2 text-base font-semibold text-map-text">
        <Footprints aria-hidden="true" size={17} className="text-mercedes-accent" />
        {t('routing:trackPickerTitle')}
      </h3>
      <p className="mt-1 text-sm leading-snug text-map-muted">
        {t('routing:trackPickerBody')}
      </p>
      <ul className="mt-3 grid gap-2">
        {tracks.map((track) => {
          const distance = formatDistance(track.distanceM)
          const modeKey = `mode${track.mode.charAt(0).toUpperCase()}${track.mode.slice(1)}`
          return (
            <li key={track.id}>
              <button
                type="button"
                onClick={() => openTrackRoute(track.source)}
                className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-map-border bg-map-elevated px-3 py-2 text-left text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">
                    {track.name}
                  </span>
                  <span className="block text-xs text-map-muted">
                    {t(`tracks:${modeKey}`)} · {distance.value} {distance.unit}
                  </span>
                </span>
                <span className="shrink-0 text-xs font-semibold text-mercedes-accent">
                  {t('routing:useTrackRoute')}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
