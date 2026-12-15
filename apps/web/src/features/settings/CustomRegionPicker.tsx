import { useEffect, useRef, useState } from 'react'
import { LocateFixed, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Map as MapLibreMap, NavigationControl } from 'maplibre-gl'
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
const DEFAULT_PICKER_ZOOM = 11
const FRAME_INSET_X = 0.14
const FRAME_INSET_Y = 0.18

export function CustomRegionPicker({
  remainingBytes,
  onClose,
  onCreate,
}: CustomRegionPickerProps) {
  const { t } = useTranslation(['settings', 'legal'])
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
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
      zoom: DEFAULT_PICKER_ZOOM,
      attributionControl: false,
      dragRotate: false,
    })
    mapRef.current = map
    map.touchZoomRotate.disableRotation()
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right')

    let frameRequest: number | null = null

    const updateBounds = () => {
      const width = container.clientWidth
      const height = container.clientHeight
      if (!width || !height) return

      const northWest = map.unproject([
        width * FRAME_INSET_X,
        height * FRAME_INSET_Y,
      ])
      const southEast = map.unproject([
        width * (1 - FRAME_INSET_X),
        height * (1 - FRAME_INSET_Y),
      ])

      setBounds({
        minLng: Math.min(northWest.lng, southEast.lng),
        maxLng: Math.max(northWest.lng, southEast.lng),
        minLat: Math.min(northWest.lat, southEast.lat),
        maxLat: Math.max(northWest.lat, southEast.lat),
      })
    }

    const scheduleUpdate = () => {
      if (frameRequest !== null) return
      frameRequest = window.requestAnimationFrame(() => {
        frameRequest = null
        updateBounds()
      })
    }

    map.on('load', scheduleUpdate)
    map.on('move', scheduleUpdate)
    map.on('resize', scheduleUpdate)

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(scheduleUpdate)
        : null
    resizeObserver?.observe(container)
    scheduleUpdate()

    return () => {
      if (frameRequest !== null) window.cancelAnimationFrame(frameRequest)
      resizeObserver?.disconnect()
      map.off('load', scheduleUpdate)
      map.off('move', scheduleUpdate)
      map.off('resize', scheduleUpdate)
      mapRef.current = null
      map.remove()
    }
  }, [])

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

  const centerMap = () => {
    setError(null)
    mapRef.current?.easeTo({
      center: INITIAL_VIEW.center,
      zoom: DEFAULT_PICKER_ZOOM,
      duration: 450,
    })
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

        <p className="mt-3 rounded-lg border border-map-border bg-map-elevated px-3 py-2 text-sm leading-snug text-map-muted">
          {t('settings:offlineCustomInstruction')}
        </p>

        <div className="relative mt-3 overflow-hidden rounded-xl border border-map-border bg-map-primary-strong">
          <div
            ref={containerRef}
            className="h-[46dvh] min-h-[18rem] w-full sm:h-[26rem]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[1]"
          >
            <div
              className="absolute rounded-lg border-2 border-mercedes-accent bg-mercedes-accent/10 shadow-[0_0_0_9999px_rgba(4,12,20,0.55)]"
              style={{
                left: `${FRAME_INSET_X * 100}%`,
                right: `${FRAME_INSET_X * 100}%`,
                top: `${FRAME_INSET_Y * 100}%`,
                bottom: `${FRAME_INSET_Y * 100}%`,
              }}
            >
              <span className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-mercedes-accent px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-accent-contrast">
                {t('settings:offlineCustomFrameLabel')}
              </span>
            </div>
          </div>
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer noopener"
            className="absolute bottom-2 right-2 z-10 rounded-md border border-map-border bg-map-primary-strong/90 px-2 py-1 text-xs text-map-text underline decoration-map-muted/40 underline-offset-4"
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
            onClick={centerMap}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-map-border bg-map-primary px-4 text-base font-semibold text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <LocateFixed aria-hidden="true" size={18} />
            {t('settings:offlineCustomReset')}
          </button>
        </div>

        {bounds ? (
          <p
            role="status"
            aria-live="polite"
            className="mt-3 text-base font-semibold text-map-text"
          >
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
