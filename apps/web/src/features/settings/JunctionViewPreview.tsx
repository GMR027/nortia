import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { motion, useReducedMotion } from 'framer-motion'
import { EyeOff, Pause, Play } from 'lucide-react'
import { JunctionView } from '../navigation/JunctionView'
import {
  resolveJunctionLayout,
  type JunctionViewMode,
  type JunctionViewSettings,
  type JunctionViewTrigger,
} from '../navigation/junctionView'
import { useUserPreferences } from './UserPreferencesContext'
import { buildJunctionPreviewCandidate } from './junctionPreview'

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
  playing,
  trigger,
  compact = false,
}: {
  playing: boolean
  trigger: JunctionViewTrigger
  compact?: boolean
}) {
  const { t } = useTranslation('settings')

  return (
    <div
      aria-hidden="true"
      className={`relative overflow-hidden rounded-lg border border-map-border bg-map-primary-strong ${
        compact ? 'h-32 sm:h-36' : 'h-[22rem]'
      }`}
    >
      <svg
        viewBox="0 0 400 300"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full"
      >
        <rect width="400" height="300" className="text-map-primary-strong" fill="currentColor" />
        <path
          d="M -20 245 C 80 220 120 260 200 235 S 330 190 420 220"
          fill="none"
          stroke="currentColor"
          strokeWidth="22"
          className="text-mercedes-blue-gray/30"
        />
        <path
          d="M 60 -20 C 90 80 40 140 100 320"
          fill="none"
          stroke="currentColor"
          strokeWidth="15"
          className="text-mercedes-blue-gray/25"
        />
        <path
          d="M 280 -20 C 250 90 310 150 270 320"
          fill="none"
          stroke="currentColor"
          strokeWidth="10"
          className="text-mercedes-blue-gray/20"
        />
        <path
          d="M -20 245 C 80 220 120 260 200 235 S 330 190 420 220"
          fill="none"
          stroke="currentColor"
          strokeWidth="4"
          strokeDasharray="10 10"
          className="text-mercedes-accent"
        />
        <circle cx="200" cy="235" r="9" fill="currentColor" className="text-mercedes-accent" />
        <circle cx="200" cy="235" r="16" fill="none" stroke="currentColor" strokeWidth="2" className="text-mercedes-accent/40" />
      </svg>

      {playing ? (
        <motion.span
          className="absolute z-10 size-3 rounded-full border-2 border-map-primary-strong bg-mercedes-accent"
          initial={{ left: '18%', top: '78%' }}
          animate={{ left: '62%', top: '34%' }}
          transition={{
            duration: 8,
            ease: 'linear',
            repeat: Infinity,
            repeatType: 'reverse',
          }}
        />
      ) : (
        <span
          className="absolute z-10 size-3 rounded-full border-2 border-map-primary-strong bg-mercedes-accent"
          style={{ left: '18%', top: '78%' }}
        />
      )}

      <span className="absolute left-2 top-2 rounded-full border border-map-border bg-map-primary/90 px-2 py-0.5 text-xs font-semibold text-map-muted">
        {t('junctionPreviewMap')}
      </span>
      <span className="absolute bottom-2 left-2 rounded-full border border-map-border bg-map-primary/90 px-2 py-0.5 text-xs font-semibold text-map-text">
        {t(TRIGGER_KEYS[trigger])}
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
              layout === 'side_by_side'
                ? 'grid grid-cols-[0.85fr_1.15fr] gap-2'
                : 'grid gap-2'
            }
          >
            {!fullscreen ? (
              <MockMap
                playing={playing}
                trigger={settings.trigger}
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
              />
            </div>
          </div>
        )}
      </div>

      {!off ? (
        <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold text-map-muted">
          {fullscreen ? (
            <span className="rounded-full border border-map-border bg-map-primary px-2.5 py-1">
              {t(TRIGGER_KEYS[settings.trigger])}
            </span>
          ) : null}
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
