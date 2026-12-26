import { useEffect, useRef, useState } from 'react'
import { Map, Maximize2, Minimize2, Sparkles } from 'lucide-react'
import { useReducedMotion } from 'framer-motion'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { useOnlineStatus } from '../offline/useOnlineStatus'
import { useMapPreferences } from '../map/MapPreferencesContext'
import { useUserPreferences } from '../settings/UserPreferencesContext'
import { formatDistance } from '../routing/format'
import { JunctionScene } from './JunctionScene'
import { ManeuverIcon } from './ManeuverIcon'
import { ManeuverProgressBar } from './ManeuverProgressBar'
import { LaneStrip } from './LaneStrip'
import { ManeuverSceneStack } from './ManeuverSceneStack'
import { ThenManeuver } from './ThenManeuver'
import { hasLaneChoice, rememberManeuverFrame } from './maneuverFrame'
import {
  maneuverProgressFraction,
  type ManeuverSceneGeometry,
} from './maneuverMap'
import { useManeuverMapCapture } from './useManeuverMapCapture'
import type { JunctionCandidate } from './junctionView'
import type { ManeuverIconName, NavigationManeuver } from './navigation'

type JunctionViewProps = {
  candidate: JunctionCandidate
  fullscreen: boolean
  layout: 'top_bottom' | 'side_by_side'
  canExitFullscreen?: boolean
  onFullscreen: () => void
  onPeekMap: () => void
  onExitFullscreen?: () => void
  /** En Ajustes se muestra como maqueta: sin botones ni relleno de navegación. */
  preview?: boolean
  /** Geometría local de la ruta alrededor de la maniobra para capturar el mapa. */
  sceneRequest?: ManeuverSceneGeometry | null
  /** Distancia absoluta recorrida sobre la ruta para ubicar el auto. */
  vehicleDistanceAlong?: number | null
  /** Precisión GPS del mismo marcador configurado para el mapa principal. */
  vehicleAccuracy?: number | null
  /** Distancia fijada al abrir la vista para la barra de aproximación. */
  initialDistance?: number | null
  /** Maniobra que llega justo después de esta. */
  following?: NavigationManeuver | null
}

function kindLabel(
  candidate: JunctionCandidate,
  t: TFunction<'navigation'>,
): string {
  switch (candidate.kind) {
    case 'roundabout':
      return t('junctionRoundabout')
    case 'lanes':
      return t('junctionLanes')
    case 'tunnel':
      return t('junctionTunnel')
    case 'bridge':
      return t('junctionBridge')
    default:
      return t('junctionManeuver')
  }
}

function iconNameFor(candidate: JunctionCandidate): ManeuverIconName {
  if (candidate.kind === 'roundabout') return 'roundabout'
  if (candidate.kind === 'tunnel' || candidate.kind === 'bridge') {
    return 'straight'
  }
  switch (candidate.direction) {
    case 'left':
      return 'left'
    case 'slight-left':
      return 'slight-left'
    case 'sharp-left':
      return 'sharp-left'
    case 'right':
      return 'right'
    case 'slight-right':
      return 'slight-right'
    case 'sharp-right':
      return 'sharp-right'
    case 'uturn':
      return 'uturn'
    default:
      return 'straight'
  }
}

export function JunctionView({
  candidate,
  fullscreen,
  layout,
  canExitFullscreen = false,
  onFullscreen,
  onPeekMap,
  onExitFullscreen,
  preview = false,
  sceneRequest = null,
  vehicleDistanceAlong = null,
  vehicleAccuracy = null,
  initialDistance = null,
  following = null,
}: JunctionViewProps) {
  const { t } = useTranslation('navigation')
  const online = useOnlineStatus()
  const night = useMapPreferences().resolvedMapStyle === 'dark'
  const systemReduceMotion = useReducedMotion()
  const { preferences } = useUserPreferences()
  const reduceMotion =
    Boolean(systemReduceMotion) || preferences.a11yReduceMotion
  const sceneFrameRef = useRef<HTMLDivElement>(null)
  const [sceneSize, setSceneSize] = useState({ width: 0, height: 0 })
  const progressRef = useRef({ id: '', initial: 1 })

  useEffect(() => {
    const element = sceneFrameRef.current
    if (!element) return

    const updateSize = () => {
      // Sin las transformaciones de la animación de entrada, que falsearían
      // el tamaño y obligarían a capturar dos veces.
      const width = element.clientWidth
      const height = element.clientHeight
      setSceneSize((previous) =>
        previous.width === width && previous.height === height
          ? previous
          : { width, height },
      )
    }

    updateSize()
    const observer = new ResizeObserver(updateSize)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const showLanes = hasLaneChoice(candidate)
  const candidateRef = useRef(candidate)
  candidateRef.current = candidate
  useEffect(() => {
    if (preview) return
    rememberManeuverFrame(
      {
        layout,
        fullscreen,
        candidate: candidateRef.current,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
      },
      sceneSize,
    )
  }, [fullscreen, layout, preview, sceneSize])

  const { capture, failed } = useManeuverMapCapture({
    geometry: sceneRequest,
    width: sceneSize.width,
    height: sceneSize.height,
    online,
    night,
  })

  const stableInitialDistance =
    initialDistance && initialDistance > 0 ? initialDistance : null
  if (
    !stableInitialDistance &&
    (progressRef.current.id !== candidate.id ||
      (preview && candidate.distance > progressRef.current.initial + 0.01))
  ) {
    progressRef.current = {
      id: candidate.id,
      initial: Math.max(candidate.distance, 1),
    }
  }
  const progressFraction = maneuverProgressFraction(
    candidate.distance,
    stableInitialDistance ?? progressRef.current.initial,
  )
  const renderer = capture
    ? 'map'
    : !sceneRequest || failed
      ? 'fallback'
      : 'loading'
  const distance = formatDistance(candidate.distance)
  const unit = distance.unit === 'm' ? t('unitM') : t('unitKm')
  const distanceText =
    candidate.distanceMode === 'inside'
      ? t('junctionRemaining', { distance: `${distance.value} ${unit}` })
      : t('inDistance', { distance: `${distance.value} ${unit}` })
  const label = kindLabel(candidate, t)
  const exitLabel =
    candidate.kind === 'roundabout' && candidate.roundaboutExit
      ? t('junctionExit', { number: candidate.roundaboutExit })
      : null
  const sceneFrameClass = `relative min-h-0 flex-1 overflow-hidden ${
    night ? 'bg-[#0a1a2b]' : 'bg-[#e6e3db]'
  } ${
    fullscreen && !preview
      ? ''
      : 'rounded-xl border border-map-border/80 shadow-[0_12px_28px_rgba(0,0,0,.22)]'
  }`

  const renderActions = (compact: boolean) => {
    if (preview) return null
    if (fullscreen) {
      return (
        <div
          className={`relative flex shrink-0 items-center gap-2 ${
            compact ? 'pointer-events-auto' : ''
          }`}
        >
          {canExitFullscreen && onExitFullscreen ? (
            <button
              type="button"
              onClick={onExitFullscreen}
              aria-label={t('junctionExitFullscreen')}
              title={t('junctionExitFullscreen')}
              className={
                compact
                  ? 'grid size-10 place-items-center rounded-xl border border-white/25 bg-map-primary-strong/80 text-white backdrop-blur-md transition-colors hover:bg-map-surface/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'
                  : 'inline-flex min-h-11 items-center gap-2 rounded-lg border border-map-border bg-map-primary/70 px-3 text-sm font-semibold text-map-text backdrop-blur transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'
              }
            >
              <Minimize2 aria-hidden="true" size={19} />
              {compact ? null : (
                <span className="hidden sm:inline">
                  {t('junctionExitFullscreen')}
                </span>
              )}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onPeekMap}
            className={
              compact
                ? 'inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-mercedes-accent px-2.5 text-xs font-semibold text-accent-contrast shadow-[0_6px_16px_rgba(242,194,0,.25)] transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'
                : 'inline-flex min-h-11 items-center gap-2 rounded-lg bg-mercedes-accent px-3 text-sm font-semibold text-accent-contrast shadow-[0_6px_16px_rgba(242,194,0,.25)] transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'
            }
          >
            <Map aria-hidden="true" size={compact ? 17 : 19} />
            {t('junctionMap')}
          </button>
        </div>
      )
    }
    return (
      <div
        className={`relative flex shrink-0 items-center gap-2 ${
          compact ? 'pointer-events-auto' : ''
        }`}
      >
        <button
          type="button"
          onClick={onFullscreen}
          aria-label={t('junctionFullscreen')}
          title={t('junctionFullscreen')}
          className={
            compact
              ? 'grid size-10 place-items-center rounded-xl border border-white/25 bg-map-primary-strong/80 text-white backdrop-blur-md transition-colors hover:bg-map-surface/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'
              : 'inline-flex min-h-11 items-center gap-2 rounded-lg border border-map-border bg-map-primary/70 px-3 text-sm font-semibold text-map-text backdrop-blur transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'
          }
        >
          <Maximize2 aria-hidden="true" size={19} />
          {compact ? null : (
            <span className="hidden whitespace-nowrap 2xl:inline">
              {t('junctionFullscreen')}
            </span>
          )}
        </button>
      </div>
    )
  }

  return (
    <section
      data-testid="junction-view"
      data-kind={candidate.kind}
      data-fullscreen={fullscreen ? 'true' : 'false'}
      data-layout={layout}
      data-preview={preview ? 'true' : 'false'}
      aria-label={`${label}. ${distanceText}. ${candidate.instruction}`}
      className={`relative flex h-full min-h-0 w-full flex-col overflow-hidden bg-map-primary-strong text-map-text ${
        fullscreen && !preview
          ? '[@media(min-width:640px)_and_(min-height:541px)]:pt-[9.5rem]'
          : ''
      }`}
    >
      <header className="relative hidden overflow-hidden border-b border-map-border/70 px-3 py-2.5 sm:px-5 sm:py-3.5 [@media(min-width:640px)_and_(min-height:541px)]:block">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_10%_-20%,rgba(242,194,0,0.22),transparent_46%),linear-gradient(115deg,rgba(92,113,134,0.16),transparent_45%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-16 size-44 rounded-full border border-mercedes-accent/10 bg-mercedes-accent/5 blur-2xl"
        />
        <div className="relative flex items-start justify-between gap-2.5 sm:gap-3">
          <div className="flex min-w-0 items-start gap-2.5 sm:gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-mercedes-accent/40 bg-gradient-to-br from-mercedes-accent/25 to-mercedes-accent/5 text-mercedes-accent shadow-[inset_0_1px_0_rgba(255,255,255,.18),0_8px_20px_rgba(0,0,0,.35)] sm:size-14 sm:rounded-2xl">
              <ManeuverIcon
                name={iconNameFor(candidate)}
                size={30}
                className="size-6 sm:size-[30px]"
              />
            </span>
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 whitespace-nowrap text-[10px] font-semibold uppercase tracking-[0.18em] text-mercedes-accent sm:text-[11px]">
                <Sparkles aria-hidden="true" size={12} />
                {t('junctionTitle')}
              </p>
              <h2 className="mt-0.5 truncate text-base font-semibold leading-tight sm:text-lg">
                {label}
                {exitLabel ? ` · ${exitLabel}` : ''}
              </h2>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 sm:mt-2 sm:gap-2">
                <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-mercedes-accent px-2.5 py-1 text-xs font-bold leading-none text-accent-contrast shadow-[0_4px_12px_rgba(242,194,0,.28)] sm:px-3 sm:text-sm">
                  {distanceText}
                </span>
                {candidate.instruction ? (
                  <p className="line-clamp-1 min-w-0 text-xs leading-snug text-map-muted sm:text-sm [@media(max-height:540px)]:hidden">
                    {candidate.instruction}
                  </p>
                ) : null}
              </div>
            </div>
          </div>

          {renderActions(false)}
        </div>
      </header>

      <div
        className={`flex min-h-0 flex-1 flex-col gap-2 ${
          fullscreen && !preview
            ? ''
            : 'p-1.5 sm:gap-2.5 sm:px-4 sm:pb-3 sm:pt-2'
        }`}
      >
        <div
          ref={sceneFrameRef}
          data-testid="junction-scene-frame"
          data-renderer={renderer}
          data-stage={sceneRequest?.stage}
          data-night={night ? 'true' : 'false'}
          className={sceneFrameClass}
        >
          {capture ? (
            <ManeuverSceneStack
              capture={capture}
              frame={sceneSize}
              kind={candidate.kind}
              direction={candidate.direction}
              label={candidate.instruction || label}
              vehicleDistance={vehicleDistanceAlong}
              vehicleAccuracy={vehicleAccuracy}
              reduceMotion={reduceMotion}
              night={night}
            />
          ) : renderer === 'fallback' ? (
            <JunctionScene candidate={candidate} night={night} />
          ) : (
            <div
              aria-hidden="true"
              className={`relative h-full w-full overflow-hidden ${
                night
                  ? 'bg-[radial-gradient(circle_at_50%_38%,#16283b_0%,#0e1f31_58%,#0a1a2b_100%)]'
                  : 'bg-[radial-gradient(circle_at_50%_38%,#f8faf8_0%,#e4e9e5_58%,#d1dcd8_100%)]'
              }`}
              data-testid="junction-scene-loading"
            >
              <div
                className={`absolute inset-0 bg-[linear-gradient(125deg,transparent_30%,rgba(255,255,255,.55)_48%,transparent_66%)] ${
                  night ? 'opacity-10' : ''
                } ${
                  reduceMotion ? '' : 'animate-pulse'
                }`}
              />
              <span className="absolute left-1/2 top-1/2 size-8 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white/50 border-t-[#2f78ee] shadow-[0_3px_12px_rgba(31,71,107,.14)]" />
            </div>
          )}
          <ManeuverProgressBar
            fraction={progressFraction}
            label={distanceText}
            reduceMotion={reduceMotion}
          />
          <div
            className={`pointer-events-none absolute inset-x-0 z-20 flex items-start gap-2 p-2 [@media(min-width:640px)_and_(min-height:541px)]:hidden ${
              fullscreen
                ? 'bottom-2 top-auto justify-end'
                : 'top-0 justify-between'
            }`}
          >
            {!fullscreen ? (
              <div className="pointer-events-auto flex min-w-0 items-center gap-1.5 rounded-xl border border-white/25 bg-map-primary-strong/85 px-1.5 py-1 text-white shadow-[0_4px_14px_rgba(0,0,0,.28)] backdrop-blur-md">
                <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-mercedes-accent text-accent-contrast">
                  <ManeuverIcon name={iconNameFor(candidate)} size={18} />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[9px] font-semibold uppercase leading-none tracking-[0.12em] text-mercedes-accent">
                    {label}
                    {exitLabel ? ` · ${exitLabel}` : ''}
                  </p>
                  <p className="mt-0.5 whitespace-nowrap text-[11px] font-bold leading-none text-white">
                    {distanceText}
                  </p>
                  <ThenManeuver
                    maneuver={following}
                    className="mt-1 text-[11px] leading-none"
                  />
                </div>
              </div>
            ) : null}
            {renderActions(true)}
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-xl ring-1 ring-inset ring-white/10"
          />
        </div>

        {showLanes && candidate.lanes ? (
          <div className={fullscreen && !preview ? 'px-3 pb-2' : ''}>
            <LaneStrip
              lanes={candidate.lanes}
              maneuverType={candidate.maneuver?.type ?? 0}
            />
          </div>
        ) : null}

        {!showLanes &&
        (candidate.kind === 'tunnel' || candidate.kind === 'bridge') ? (
          <p
            className={`truncate text-center text-sm text-map-muted ${
              fullscreen && !preview ? 'px-3 pb-2' : ''
            }`}
          >
            {candidate.surface?.name ||
              candidate.instruction ||
              (candidate.kind === 'tunnel'
                ? t('junctionTunnelHint')
                : t('junctionBridgeHint'))}
          </p>
        ) : null}
      </div>
    </section>
  )
}
