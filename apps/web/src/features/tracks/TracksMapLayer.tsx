import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  MapPinned,
  Navigation,
  Route,
  X,
} from 'lucide-react'
import type {
  AddLayerObject,
  GeoJSONSource,
  Map as MapLibreMap,
} from 'maplibre-gl'
import { useMap } from '../map/MapContext'
import { useMapPreferences } from '../map/MapPreferencesContext'
import { useOfflinePlaces } from '../places/OfflinePlacesContext'
import { useRoutePlanner } from '../routing/RoutePlannerContext'
import { formatDistance } from '../routing/format'
import { useTracks } from './api'
import {
  parseWaypoints,
  trackBounds,
  trackPointsFromTrack,
  type TrackGeometrySource,
} from './trackGeometry'
import {
  TRACK_LINE_LAYER_ID,
  TRACK_WAYPOINT_LABEL_LAYER_ID,
  TRACK_WAYPOINT_LAYER_ID,
} from './mapLayerIds'
import type { TrackMode, TrackWaypoint } from './types'

const TRACKS_SOURCE_ID = 'nortia-tracks-source'
const TRACKS_CASING_LAYER_ID = 'nortia-tracks-casing'
const WAYPOINTS_SOURCE_ID = 'nortia-track-waypoints-source'

const MODE_COLORS: Record<TrackMode, string> = {
  walk: '#2f9e6f',
  bike: '#38bdf8',
  car: '#f2c200',
  truck: '#b45309',
  ebike: '#0f766e',
}

type TrackLayerItem = {
  id: string
  name: string
  mode: TrackMode
  local: boolean
  startedAt: string
  distanceM: number
  source: TrackGeometrySource
  waypoints: TrackWaypoint[]
}

const TRACK_LAYER_IDS = [
  TRACKS_CASING_LAYER_ID,
  TRACK_LINE_LAYER_ID,
  TRACK_WAYPOINT_LABEL_LAYER_ID,
  TRACK_WAYPOINT_LAYER_ID,
]

function ensureLayers(map: MapLibreMap) {
  if (!map.getLayer(TRACKS_CASING_LAYER_ID)) {
    const casing: AddLayerObject = {
      id: TRACKS_CASING_LAYER_ID,
      type: 'line',
      source: TRACKS_SOURCE_ID,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#ffffff',
        'line-width': ['case', ['get', 'selected'], 9, 7],
        'line-opacity': 0.85,
      },
    }
    map.addLayer(casing)
  }

  if (!map.getLayer(TRACK_LINE_LAYER_ID)) {
    const line: AddLayerObject = {
      id: TRACK_LINE_LAYER_ID,
      type: 'line',
      source: TRACKS_SOURCE_ID,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': [
          'match',
          ['get', 'mode'],
          'walk',
          MODE_COLORS.walk,
          'bike',
          MODE_COLORS.bike,
          'car',
          MODE_COLORS.car,
          'truck',
          MODE_COLORS.truck,
          'ebike',
          MODE_COLORS.ebike,
          '#f2c200',
        ],
        'line-width': ['case', ['get', 'selected'], 6, 4],
        'line-opacity': 0.95,
      },
    }
    map.addLayer(line)
  }

  if (!map.getLayer(TRACK_WAYPOINT_LAYER_ID)) {
    map.addLayer({
      id: TRACK_WAYPOINT_LAYER_ID,
      type: 'circle',
      source: WAYPOINTS_SOURCE_ID,
      paint: {
        'circle-radius': ['case', ['get', 'selected'], 8, 6],
        'circle-color': '#f2c200',
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 2,
      },
    })
  }

  if (!map.getLayer(TRACK_WAYPOINT_LABEL_LAYER_ID)) {
    map.addLayer({
      id: TRACK_WAYPOINT_LABEL_LAYER_ID,
      type: 'symbol',
      source: WAYPOINTS_SOURCE_ID,
      filter: ['!=', ['get', 'label'], ''],
      layout: {
        'text-field': ['get', 'label'],
        'text-font': ['Noto Sans Bold'],
        'text-size': 11,
        'text-offset': [0, 1.3],
        'text-anchor': 'top',
        'text-allow-overlap': true,
        'text-ignore-placement': true,
      },
      paint: {
        'text-color': '#0b1a2b',
        'text-halo-color': '#ffffff',
        'text-halo-width': 1.5,
      },
    })
  }
}

export function TracksMapLayer({ visible = true }: { visible?: boolean }) {
  const { t } = useTranslation(['tracks', 'map'])
  const { map } = useMap()
  const { resolvedMapStyle: mapStyle } = useMapPreferences()
  const { tracks: localTracks, loaded } = useOfflinePlaces()
  const tracksQuery = useTracks()
  const { openRouteTo, openTrackRoute } = useRoutePlanner()
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null)
  const [searchParams, setSearchParams] = useSearchParams()

  const tracks = useMemo<TrackLayerItem[]>(() => {
    const localIds = new Set(localTracks.map((track) => track.id))
    const server = (tracksQuery.data ?? []).filter(
      (track) => !localIds.has(track.id),
    )

    const items: TrackLayerItem[] = localTracks.map((track) => ({
      id: track.id,
      name: track.name,
      mode: track.mode,
      local: true,
      startedAt: track.startedAt,
      distanceM: track.distanceM,
      source: track,
      waypoints: parseWaypoints(track.waypoints),
    }))

    for (const track of server) {
      items.push({
        id: track.id,
        name: track.name || t('tracks:title'),
        mode: track.mode,
        local: false,
        startedAt: track.started_at,
        distanceM: track.distance_m ?? 0,
        source: track,
        waypoints: parseWaypoints(track.waypoints),
      })
    }

    return items.sort((a, b) => b.startedAt.localeCompare(a.startedAt))
  }, [localTracks, t, tracksQuery.data])

  const selectedTrack =
    tracks.find((track) => track.id === selectedTrackId) ?? null

  const clearTrackParam = useCallback(() => {
    setSearchParams(
      (current) => {
        if (!current.has('track')) return current
        const next = new URLSearchParams(current)
        next.delete('track')
        return next
      },
      { replace: true },
    )
  }, [setSearchParams])

  const trackParam = searchParams.get('track')

  useEffect(() => {
    if (!trackParam) return

    const found = tracks.find((track) => track.id === trackParam)
    if (!found) {
      if (!tracksQuery.isLoading && loaded) clearTrackParam()
      return
    }

    setSelectedTrackId(found.id)
    const bounds = trackBounds(trackPointsFromTrack(found.source))
    if (map && bounds) {
      const lngPad = Math.max((bounds.maxLng - bounds.minLng) * 0.1, 0.002)
      const latPad = Math.max((bounds.maxLat - bounds.minLat) * 0.1, 0.002)
      map.fitBounds(
        [
          [bounds.minLng - lngPad, bounds.minLat - latPad],
          [bounds.maxLng + lngPad, bounds.maxLat + latPad],
        ],
        {
          padding: { top: 180, bottom: 190, left: 70, right: 70 },
          maxZoom: 16,
          duration: 700,
        },
      )
    }
    clearTrackParam()
  }, [clearTrackParam, loaded, map, trackParam, tracks, tracksQuery.isLoading])

  useEffect(() => {
    if (!map) return

    const lineFeatures = visible
      ? tracks.flatMap((track) => {
          const coordinates = trackPointsFromTrack(track.source)
          if (coordinates.length < 2) return []
          return [
            {
              type: 'Feature' as const,
              geometry: {
                type: 'LineString' as const,
                coordinates,
              },
              properties: {
                id: track.id,
                mode: track.mode,
                selected: track.id === selectedTrackId,
              },
            },
          ]
        })
      : []

    const waypointFeatures = visible
      ? tracks.flatMap((track) =>
          track.waypoints.map((waypoint, index) => ({
            type: 'Feature' as const,
            geometry: {
              type: 'Point' as const,
              coordinates: [waypoint.lng, waypoint.lat] as [number, number],
            },
            properties: {
              id: track.id,
              index,
              label: waypoint.label?.trim() ?? '',
              selected: track.id === selectedTrackId,
            },
          })),
        )
      : []

    const lineData = {
      type: 'FeatureCollection' as const,
      features: lineFeatures,
    }
    const waypointData = {
      type: 'FeatureCollection' as const,
      features: waypointFeatures,
    }

    const apply = () => {
      try {
        const lineSource = map.getSource(TRACKS_SOURCE_ID) as
          | GeoJSONSource
          | undefined
        if (!lineSource) {
          map.addSource(TRACKS_SOURCE_ID, { type: 'geojson', data: lineData })
        } else {
          lineSource.setData(lineData)
        }

        const waypointSource = map.getSource(WAYPOINTS_SOURCE_ID) as
          | GeoJSONSource
          | undefined
        if (!waypointSource) {
          map.addSource(WAYPOINTS_SOURCE_ID, {
            type: 'geojson',
            data: waypointData,
          })
        } else {
          waypointSource.setData(waypointData)
        }

        ensureLayers(map)
        for (const layerId of TRACK_LAYER_IDS) {
          if (map.getLayer(layerId)) {
            map.setLayoutProperty(
              layerId,
              'visibility',
              visible ? 'visible' : 'none',
            )
          }
        }
      } catch {
        // El estilo todavía se está cargando; style.load vuelve a intentarlo.
      }
    }

    apply()
    map.on('style.load', apply)

    return () => {
      map.off('style.load', apply)
    }
  }, [map, mapStyle, selectedTrackId, tracks, visible])

  useEffect(() => {
    if (!map) return

    const onSelectTrack = (event: {
      features?: Array<{ properties?: Record<string, unknown> }>
    }) => {
      const id = event.features?.[0]?.properties?.id
      if (typeof id !== 'string') return
      setSelectedTrackId(id)
    }

    const onEnter = () => {
      map.getCanvas().style.cursor = 'pointer'
    }
    const onLeave = () => {
      map.getCanvas().style.cursor = ''
    }

    map.on('click', TRACK_LINE_LAYER_ID, onSelectTrack)
    map.on('click', TRACK_WAYPOINT_LAYER_ID, onSelectTrack)
    map.on('mouseenter', TRACK_LINE_LAYER_ID, onEnter)
    map.on('mouseleave', TRACK_LINE_LAYER_ID, onLeave)
    map.on('mouseenter', TRACK_WAYPOINT_LAYER_ID, onEnter)
    map.on('mouseleave', TRACK_WAYPOINT_LAYER_ID, onLeave)

    return () => {
      map.off('click', TRACK_LINE_LAYER_ID, onSelectTrack)
      map.off('click', TRACK_WAYPOINT_LAYER_ID, onSelectTrack)
      map.off('mouseenter', TRACK_LINE_LAYER_ID, onEnter)
      map.off('mouseleave', TRACK_LINE_LAYER_ID, onLeave)
      map.off('mouseenter', TRACK_WAYPOINT_LAYER_ID, onEnter)
      map.off('mouseleave', TRACK_WAYPOINT_LAYER_ID, onLeave)
    }
  }, [map])

  if (!visible || !selectedTrack) return null

  const distance = formatDistance(selectedTrack.distanceM)
  const modeKey = `mode${selectedTrack.mode.charAt(0).toUpperCase()}${selectedTrack.mode.slice(1)}`

  return (
    <div
      role="region"
      aria-label={t('map:trackCardAria')}
      data-testid="track-map-card"
      className="absolute bottom-36 left-1/2 z-30 max-h-[55dvh] w-[min(24rem,calc(100%-1.5rem))] -translate-x-1/2 overflow-y-auto rounded-2xl border border-map-border bg-map-primary-strong/95 p-4 text-map-text shadow-panel backdrop-blur"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-base font-semibold">
            {selectedTrack.name}
          </p>
          <p className="mt-1 text-sm text-map-muted">
            {t(`tracks:${modeKey}`)} · {distance.value} {distance.unit} ·{' '}
            {t('tracks:points')}: {selectedTrack.waypoints.length}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSelectedTrackId(null)}
          aria-label={t('map:trackCardClose')}
          title={t('map:trackCardClose')}
          className="grid size-10 shrink-0 place-items-center rounded-lg text-map-muted transition-colors hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <X aria-hidden="true" size={18} />
        </button>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            if (openTrackRoute(selectedTrack.source)) {
              setSelectedTrackId(null)
            }
          }}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-mercedes-accent px-3 text-sm font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <Route aria-hidden="true" size={17} />
          {t('tracks:useAsRoute')}
        </button>
        <Link
          to={`/tracks/${selectedTrack.id}`}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-map-border bg-map-primary px-3 text-sm font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <MapPinned aria-hidden="true" size={17} />
          {t('tracks:viewTrack')}
        </Link>
      </div>

      {selectedTrack.waypoints.length > 0 ? (
        <div className="mt-3 border-t border-map-border/70 pt-3">
          <p className="text-sm font-semibold">
            {t('tracks:waypointsTitle')}
          </p>
          <ul className="mt-2 grid gap-2">
            {selectedTrack.waypoints.map((waypoint, index) => {
              const label =
                waypoint.label ||
                t('tracks:waypointNumber', { number: index + 1 })
              return (
                <li
                  key={`${waypoint.lat}-${waypoint.lng}-${index}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-map-border bg-map-primary px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{label}</p>
                    <p className="text-xs text-map-muted">
                      {waypoint.lat.toFixed(5)}, {waypoint.lng.toFixed(5)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      openRouteTo({
                        id: `track-${selectedTrack.id}-${index}`,
                        label,
                        detail: `${waypoint.lat.toFixed(5)}, ${waypoint.lng.toFixed(5)}`,
                        lat: waypoint.lat,
                        lng: waypoint.lng,
                      })
                      setSelectedTrackId(null)
                    }}
                    className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg border border-map-border bg-map-elevated px-2.5 text-xs font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    <Navigation aria-hidden="true" size={14} />
                    {t('tracks:goToPoint')}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
