import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  Map as MapLibreMap,
  NavigationControl,
  type GeoJSONSource,
} from 'maplibre-gl'
import { INITIAL_VIEW } from '../../map/config'
import { BASE_STYLES } from '../offline/styles'
import { estimateRegionBytes } from '../offline/tiles'
import { formatBytes } from '../offline/format'
import { MAX_REGION_BYTES } from '../offline/constants'
import type { Bounds } from '../offline/tiles'
import type { CustomRegionInput } from '../offline/types'

type CustomRegionPickerProps = {
  remainingBytes: number
  onClose: () => void
  onCreate: (input: CustomRegionInput) => Promise<unknown>
}

const MIN_ZOOM = 6
const MAX_ZOOM = 14
const SOURCE_ID = 'nortia-offline-selection'

function rectangleGeoJson(
  start: [number, number] | null,
  end: [number, number] | null,
) {
  if (!start || !end) {
    return {
      type: 'FeatureCollection' as const,
      features: [],
    }
  }

  const minLng = Math.min(start[0], end[0])
  const maxLng = Math.max(start[0], end[0])
  const minLat = Math.min(start[1], end[1])
  const maxLat = Math.max(start[1], end[1])

  return {
    type: 'FeatureCollection' as const,
    features: [
      {
        type: 'Feature' as const,
        geometry: {
          type: 'Polygon' as const,
          coordinates: [
            [
              [minLng, minLat],
              [maxLng, minLat],
              [maxLng, maxLat],
              [minLng, maxLat],
              [minLng, minLat],
            ],
          ],
        },
        properties: {},
      },
    ],
  }
}

function boundsFromPoints(
  start: [number, number],
  end: [number, number],
): Bounds {
  return {
    minLng: Math.min(start[0], end[0]),
    maxLng: Math.max(start[0], end[0]),
    minLat: Math.min(start[1], end[1]),
    maxLat: Math.max(start[1], end[1]),
  }
}

export function CustomRegionPicker({
  remainingBytes,
  onClose,
  onCreate,
}: CustomRegionPickerProps) {
  const { t } = useTranslation(['settings', 'legal'])
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const startRef = useRef<[number, number] | null>(null)
  const endRef = useRef<[number, number] | null>(null)
  const [start, setStart] = useState<[number, number] | null>(null)
  const [end, setEnd] = useState<[number, number] | null>(null)
  const [bounds, setBounds] = useState<Bounds | null>(null)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const map = new MapLibreMap({
      container,
      style: BASE_STYLES.mercedes,
      center: INITIAL_VIEW.center,
      zoom: 10,
      attributionControl: false,
      dragRotate: false,
    })
    mapRef.current = map
    map.getCanvas().style.cursor = 'crosshair'
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right')

    const updateSelection = (
      nextStart: [number, number] | null,
      nextEnd: [number, number] | null,
    ) => {
      const source = map.getSource(SOURCE_ID) as GeoJSONSource | undefined
      source?.setData(rectangleGeoJson(nextStart, nextEnd))
    }

    map.on('load', () => {
      map.addSource(SOURCE_ID, {
        type: 'geojson',
        data: rectangleGeoJson(startRef.current, endRef.current),
      })
      map.addLayer({
        id: `${SOURCE_ID}-fill`,
        type: 'fill',
        source: SOURCE_ID,
        paint: {
          'fill-color': '#f2c200',
          'fill-opacity': 0.22,
        },
      })
      map.addLayer({
        id: `${SOURCE_ID}-line`,
        type: 'line',
        source: SOURCE_ID,
        paint: {
          'line-color': '#f2c200',
          'line-width': 2,
        },
      })
    })

    const onClick = (event: { lngLat: { lng: number; lat: number } }) => {
      const point: [number, number] = [event.lngLat.lng, event.lngLat.lat]

      if (!startRef.current || endRef.current) {
        startRef.current = point
        endRef.current = null
        setStart(point)
        setEnd(null)
        setBounds(null)
        updateSelection(point, null)
        return
      }

      endRef.current = point
      setEnd(point)
      const next = boundsFromPoints(startRef.current, point)
      setBounds(next)
      updateSelection(startRef.current, point)
      map.fitBounds(
        [
          [next.minLng, next.minLat],
          [next.maxLng, next.maxLat],
        ],
        { padding: 48, duration: 450, maxZoom: 15 },
      )
    }

    map.on('click', onClick)

    return () => {
      map.off('click', onClick)
      mapRef.current = null
      map.remove()
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    const source = map?.getSource(SOURCE_ID) as GeoJSONSource | undefined
    source?.setData(rectangleGeoJson(start, end))
  }, [end, start])

  const estimate = bounds
    ? estimateRegionBytes({
        min_lng: bounds.minLng,
        min_lat: bounds.minLat,
        max_lng: bounds.maxLng,
        max_lat: bounds.maxLat,
        min_zoom: MIN_ZOOM,
        max_zoom: MAX_ZOOM,
      })
    : 0
  const tooLarge = estimate > MAX_REGION_BYTES
  const overQuota = estimate > remainingBytes
  const canCreate =
    Boolean(bounds) && name.trim().length > 0 && !tooLarge && !overQuota && !busy

  const reset = () => {
    startRef.current = null
    endRef.current = null
    setStart(null)
    setEnd(null)
    setBounds(null)
    const map = mapRef.current
    const source = map?.getSource(SOURCE_ID) as GeoJSONSource | undefined
    source?.setData(rectangleGeoJson(null, null))
  }

  const handleCreate = async () => {
    if (!bounds || !canCreate) return
    setBusy(true)
    setError(null)

    try {
      const created = await onCreate({
        name: name.trim(),
        minLng: bounds.minLng,
        minLat: bounds.minLat,
        maxLng: bounds.maxLng,
        maxLat: bounds.maxLat,
        minZoom: MIN_ZOOM,
        maxZoom: MAX_ZOOM,
      })
      if (created) onClose()
    } catch {
      setError(t('settings:offlineCustomError'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="offline-picker-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-6"
    >
      <div className="max-h-[95dvh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-map-border bg-map-primary-strong p-4 text-map-text shadow-panel sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="offline-picker-title"
              className="text-title font-semibold leading-tight"
            >
              {t('settings:offlineCustomTitle')}
            </h2>
            <p className="mt-1 text-base leading-relaxed text-map-muted">
              {t('settings:offlineCustomBody')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('settings:offlineCustomCancel')}
            className="grid min-h-11 min-w-11 place-items-center rounded-lg border border-map-border bg-map-primary text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <X aria-hidden="true" size={20} />
          </button>
        </div>

        <p className="mt-3 text-base leading-snug text-map-muted">
          {bounds
            ? t('settings:offlineCustomInstruction')
            : t('settings:offlineCustomStart')}
        </p>

        <div className="relative mt-3 overflow-hidden rounded-xl border border-map-border">
          <div ref={containerRef} className="h-[42dvh] min-h-[16rem] w-full" />
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer noopener"
            className="absolute bottom-2 right-2 rounded-md border border-map-border bg-map-primary-strong/90 px-2 py-1 text-xs text-map-text underline decoration-map-muted/40 underline-offset-4"
          >
            {t('legal:osmCredit')}
          </a>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <label className="grid gap-1">
            <span className="text-base font-semibold">
              {t('settings:offlineCustomName')}
            </span>
            <input
              type="text"
              value={name}
              maxLength={80}
              onChange={(event) => setName(event.target.value)}
              placeholder={t('settings:offlineCustomNamePlaceholder')}
              className="min-h-12 rounded-lg border border-map-border bg-map-primary px-3 text-base text-map-text placeholder:text-map-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            />
          </label>
          <button
            type="button"
            onClick={reset}
            className="min-h-12 rounded-lg border border-map-border bg-map-primary px-4 text-base font-semibold text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {t('settings:offlineCustomReset')}
          </button>
        </div>

        {bounds ? (
          <p className="mt-3 text-base font-semibold text-map-text">
            {t('settings:offlineCustomEstimate', {
              size: formatBytes(estimate),
            })}
          </p>
        ) : null}

        {tooLarge ? (
          <p role="alert" className="mt-2 text-base text-warning">
            {t('settings:offlineRegionTooLarge')}
          </p>
        ) : overQuota ? (
          <p role="alert" className="mt-2 text-base text-warning">
            {t('settings:offlineQuotaExceeded')}
          </p>
        ) : null}

        {error ? (
          <p role="alert" className="mt-2 text-base text-warning">
            {error}
          </p>
        ) : null}

        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-12 rounded-lg border border-map-border bg-map-primary px-4 text-base font-semibold text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {t('settings:offlineCustomCancel')}
          </button>
          <button
            type="button"
            onClick={() => void handleCreate()}
            disabled={!canCreate}
            className="min-h-12 rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy
              ? t('settings:offlineCreating')
              : t('settings:offlineCustomCreate')}
          </button>
        </div>
      </div>
    </div>
  )
}
