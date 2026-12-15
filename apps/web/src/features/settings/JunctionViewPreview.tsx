import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useReducedMotion } from 'framer-motion'
import { EyeOff, Pause, Play } from 'lucide-react'
import { JunctionView } from '../navigation/JunctionView'
import {
  resolveJunctionLayout,
  type JunctionViewMode,
  type JunctionViewSettings,
  type JunctionViewTrigger,
} from '../navigation/junctionView'
import { useUserPreferences } from './UserPreferencesContext'
import {
  buildJunctionPreviewCandidate,
  JUNCTION_PREVIEW_ROUTE_END,
  JUNCTION_PREVIEW_ROUTE_PATH,
  JUNCTION_PREVIEW_SCENE,
  junctionPreviewMarkerPoint,
} from './junctionPreview'

const TRIGGER_KEYS: Record<JunctionViewTrigger, string> = {
  all_maneuvers: 'junctionPreviewTriggerAuto',
  complex_only: 'junctionPreviewTriggerComplex',
  manual: 'junctionPreviewTriggerManual',
}

const DURATION_KEYS: Record<JunctionViewSettings['duration'], string> = {
  until_passed: 'junctionPreviewDurationUntilPassed',
  '3s': 'junctionPreviewDuration3s',
  '5s': 'junctionPreviewDuration5s',
}

function useViewportWidth(): number {
  const [width, setWidth] = useState(() =>
    typeof window === 'undefined' ? 1024 : window.innerWidth,
  )

  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  return width
}

/** Miniatura que acompaña a cada opción de modo. */
export function ModeMiniPreview({ mode }: { mode: JunctionViewMode }) {
  return (
    <span
      aria-hidden="true"
      className="relative block h-20 overflow-hidden rounded-lg border border-map-border bg-map-primary-strong"
    >
      {mode === 'split' ? (
        <span className="grid h-full grid-cols-2 gap-1 p-1">
          <span className="rounded bg-mercedes-blue-gray/25">
            <span className="mx-auto mt-5 block h-1 w-8 rounded-full bg-map-muted/50" />
            <span className="mx-auto mt-2 block h-1 w-6 rounded-full bg-map-muted/30" />
          </span>
          <span className="grid place-items-center rounded border border-mercedes-accent/60 bg-map-elevated">
            <span className="text-lg text-mercedes-accent">↱</span>
          </span>
        </span>
      ) : mode === 'fullscreen' ? (
        <span className="relative block h-full bg-mercedes-blue-gray/20">
          <span className="absolute inset-x-2 inset-y-2 grid place-items-center rounded border border-mercedes-accent/60 bg-map-elevated/95">
            <span className="text-lg text-mercedes-accent">↱</span>
          </span>
        </span>
      ) : (
        <span className="grid h-full place-items-center text-map-muted">
          <EyeOff size={22} />
        </span>
      )}
    </span>
  )
}

function MockMap({
  progress,
  compact = false,
}: {
  progress: number
  compact?: boolean
}) {
  const { t } = useTranslation('settings')
  const marker = junctionPreviewMarkerPoint(progress)

  return (
    <div
      data-testid="junction-preview-map"
      aria-hidden="true"
      className={`relative overflow-hidden rounded-lg border border-map-border bg-map-primary-strong ${
        compact ? 'h-40 sm:h-44' : 'h-[22rem]'
      }`}
    >
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
      >
        <path
          d="M 0 0 L 30 0 C 24 14 16 20 0 24 Z"
          fill="currentColor"
          className="text-map-surface"
        />
        <path
          d="M 100 100 L 68 100 C 74 88 86 80 100 74 Z"
          fill="currentColor"
          className="text-map-surface"
        />
        <path
          d="M 23 -4 C 17 30 29 62 21 104"
          fill="none"
          stroke="currentColor"
          strokeWidth={12}
          vectorEffect="non-scaling-stroke"
          className="text-mercedes-blue-gray/25"
        />
        <path
          d="M 73 -4 C 79 26 67 64 75 104"
          fill="none"
          stroke="currentColor"
          strokeWidth={9}
          vectorEffect="non-scaling-stroke"
          className="text-mercedes-blue-gray/20"
        />
        <path
          d="M -4 25 C 30 21 63 29 104 19"
          fill="none"
          stroke="currentColor"
          strokeWidth={8}
          vectorEffect="non-scaling-stroke"
          className="text-mercedes-blue-gray/20"
        />
        <path
          d={JUNCTION_PREVIEW_ROUTE_PATH}
          fill="none"
          stroke="currentColor"
          strokeWidth={28}
          vectorEffect="non-scaling-stroke"
          className="text-mercedes-blue-gray/30"
        />
        <path
          d={JUNCTION_PREVIEW_ROUTE_PATH}
          fill="none"
          stroke="currentColor"
          strokeWidth={24}
          vectorEffect="non-scaling-stroke"
          className="text-map-elevated"
        />
        <path
          d={JUNCTION_PREVIEW_ROUTE_PATH}
          fill="none"
          stroke="currentColor"
          strokeWidth={9}
          vectorEffect="non-scaling-stroke"
          className="text-map-text"
        />
        <path
          d={JUNCTION_PREVIEW_ROUTE_PATH}
          fill="none"
          stroke="currentColor"
          strokeWidth={5}
          vectorEffect="non-scaling-stroke"
          className="text-mercedes-accent"
        />
      </svg>

      <span
        className="absolute z-[5] size-7 -translate-x-1/2 -translate-y-1/2 rounded-full border border-mercedes-accent/50 bg-mercedes-accent/10"
        style={{
          left: `${JUNCTION_PREVIEW_ROUTE_END.x}%`,
          top: `${JUNCTION_PREVIEW_ROUTE_END.y}%`,
        }}
      />
      <span
        className="absolute z-[6] size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-mercedes-accent"
        style={{
          left: `${JUNCTION_PREVIEW_ROUTE_END.x}%`,
          top: `${JUNCTION_PREVIEW_ROUTE_END.y}%`,
        }}
      />
      <span
        data-testid="junction-preview-marker"
        className="absolute z-10 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-map-primary-strong bg-mercedes-accent shadow"
        style={{
          left: `${marker.x}%`,
          top: `${marker.y}%`,
          transition: 'left 850ms linear, top 850ms linear',
        }}
      />

      <span className="absolute left-2 top-2 z-10 rounded-full border border-map-border bg-map-primary/90 px-2 py-0.5 text-xs font-semibold text-map-muted">
        {t('junctionPreviewMap')}
      </span>
    </div>
  )
}

export function JunctionViewPreview({
  settings,
  dirty,
}: {
  settings: JunctionViewSettings
  dirty: boolean
}) {
  const { t } = useTranslation('settings')
  const { preferences } = useUserPreferences()
  const systemReduceMotion = useReducedMotion()
  const reduceMotion =
    Boolean(systemReduceMotion) || preferences.a11yReduceMotion
  const [playing, setPlaying] = useState(false)
  const [distance, setDistance] = useState(settings.distanceM)
  const viewportWidth = useViewportWidth()

  const off = settings.mode === 'off'
  const fullscreen = settings.mode === 'fullscreen'
  const layout = resolveJunctionLayout(settings.layout, viewportWidth)
  const approachProgress =
    settings.distanceM > 60
      ? Math.min(
          1,
          Math.max(0, (settings.distanceM - distance) / (settings.distanceM - 60)),
        )
      : 0
  const candidate = useMemo(
    () =>
      buildJunctionPreviewCandidate(
        t('junctionPreviewInstruction'),
        distance,
      ),
    [distance, t],
  )

  useEffect(() => {
    setDistance(settings.distanceM)
  }, [settings.distanceM])

  useEffect(() => {
    if (reduceMotion) setPlaying(false)
  }, [reduceMotion])

  useEffect(() => {
    if (!playing || reduceMotion || off) return

    const timer = window.setInterval(() => {
      setDistance((current) =>
        current <= 60
          ? settings.distanceM
          : Math.max(60, current - 50),
      )
    }, 900)

    return () => window.clearInterval(timer)
  }, [off, playing, reduceMotion, settings.distanceM])

  return (
    <section
      aria-label={t('junctionPreviewAria')}
      className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-title font-semibold leading-tight">
            {t('junctionPreviewTitle')}
          </h2>
          <p className="mt-1 text-base leading-snug text-map-muted">
            {t('junctionPreviewBody')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${
              dirty
                ? 'border-warning/50 bg-warning/10 text-warning'
                : 'border-success/40 bg-success/10 text-success'
            }`}
          >
            {dirty
              ? t('junctionPreviewUnsaved')
              : t('junctionPreviewSaved')}
          </span>
          {!off && !reduceMotion ? (
            <button
              type="button"
              onClick={() => setPlaying((current) => !current)}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-map-border bg-map-primary px-3 text-sm font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              {playing ? (
                <Pause aria-hidden="true" size={17} />
              ) : (
                <Play aria-hidden="true" size={17} />
              )}
              {playing
                ? t('junctionPreviewPause')
                : t('junctionPreviewPlay')}
            </button>
          ) : null}
        </div>
      </div>

      {reduceMotion && !off ? (
        <p className="mt-3 text-sm leading-snug text-map-muted">
          {t('junctionPreviewReduced')}
        </p>
      ) : null}

      <div
        data-testid="junction-preview"
        data-mode={settings.mode}
        className="mt-4 rounded-xl border border-map-border bg-map-primary p-2"
      >
        {off ? (
          <div className="grid min-h-[16rem] place-items-center rounded-lg border border-dashed border-map-border bg-map-primary-strong px-6 py-10 text-center">
            <div>
              <EyeOff
                aria-hidden="true"
                size={32}
                className="mx-auto text-map-muted"
              />
              <p className="mt-3 text-body font-semibold text-map-text">
                {t('junctionPreviewOff')}
              </p>
              <p className="mt-1 text-base leading-snug text-map-muted">
                {t('junctionPreviewOffBody')}
              </p>
            </div>
          </div>
        ) : (
          <div
            className={
              fullscreen
                ? 'grid gap-2'
                : layout === 'side_by_side'
                  ? 'grid grid-cols-[minmax(0,1fr)_minmax(0,2.6fr)] gap-2 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]'
                  : 'grid gap-2'
            }
          >
            {!fullscreen ? (
              <MockMap
                progress={approachProgress}
                compact={layout === 'top_bottom'}
              />
            ) : null}
            <div
              data-testid="junction-preview-view"
              className={`overflow-hidden rounded-lg border border-map-border ${
                fullscreen
                  ? 'h-[24rem] sm:h-[26rem]'
                  : layout === 'side_by_side'
                    ? 'h-[22rem]'
                    : 'h-[20rem]'
              }`}
            >
              <JunctionView
                preview
                candidate={candidate}
                fullscreen={fullscreen}
                layout={layout}
                onFullscreen={() => undefined}
                onPeekMap={() => undefined}
                sceneRequest={JUNCTION_PREVIEW_SCENE}
                vehicleDistanceAlong={Math.max(
                  0,
                  Math.min(
                    JUNCTION_PREVIEW_SCENE.endDistance - 8,
                    JUNCTION_PREVIEW_SCENE.actionDistance - distance,
                  ),
                )}
              />
            </div>
          </div>
        )}
      </div>

      {!off ? (
        <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold text-map-muted">
          <span className="rounded-full border border-map-border bg-map-primary px-2.5 py-1">
            {t(TRIGGER_KEYS[settings.trigger])}
          </span>
          <span className="rounded-full border border-map-border bg-map-primary px-2.5 py-1">
            {t('junctionPreviewDistanceChip', {
              distance: settings.distanceM,
            })}
          </span>
          <span className="rounded-full border border-map-border bg-map-primary px-2.5 py-1">
            {t(DURATION_KEYS[settings.duration])}
          </span>
        </div>
      ) : null}
    </section>
  )
}
