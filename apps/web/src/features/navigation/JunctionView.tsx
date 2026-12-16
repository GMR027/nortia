import { useEffect, useRef, useState } from 'react'
import { Map, Maximize2, Minimize2, Sparkles } from 'lucide-react'
import { useReducedMotion } from 'framer-motion'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { useOnlineStatus } from '../offline/useOnlineStatus'
import { useImmersive3D } from '../map/useImmersive3D'
import { useUserPreferences } from '../settings/UserPreferencesContext'
import { formatDistance } from '../routing/format'
import { JunctionScene } from './JunctionScene'
import { Maneuver3DScene } from './Maneuver3DScene'
import { ManeuverIcon } from './ManeuverIcon'
import { ManeuverProgressBar } from './ManeuverProgressBar'
import { ManeuverScene } from './ManeuverScene'
import {
  maneuverProgressFraction,
  type ManeuverSceneGeometry,
} from './maneuverMap'
import { resolveJunctionSceneRenderer } from './maneuver3d/capturePlan'
import { useManeuver3DCapture } from './useManeuver3DCapture'
import { useManeuverMapCapture } from './useManeuverMapCapture'
import type { JunctionCandidate, LaneState } from './junctionView'
import type { ManeuverIconName } from './navigation'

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
  /** Distancia fijada al abrir la vista para la barra de aproximación. */
  initialDistance?: number | null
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

const LANE_STATE_DOT: Record<LaneState, string> = {
  recommended: 'bg-mercedes-accent shadow-[0_0_10px_rgba(242,194,0,.6)]',
  possible: 'bg-[#d0d0d0]',
  invalid: 'bg-[#5a5a5a]',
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
  initialDistance = null,
}: JunctionViewProps) {
  const { t } = useTranslation('navigation')
  const online = useOnlineStatus()
  const { enabled: immersive3D } = useImmersive3D()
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
      const rect = element.getBoundingClientRect()
      const width = Math.round(rect.width)
      const height = Math.round(rect.height)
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

  // Mapa 3D inmersivo activo: intentamos primero el motor 3D procedural.
  // Si falla (sin red/caché, timeout o WebGL), caemos al motor 2D de siempre.
  // La maqueta de Ajustes usa una geometría de muestra que no sigue calles
  // reales; ahí conservamos el motor 2D para no desalinear la ruta.
  const allow3D = immersive3D && !preview
  const threeD = useManeuver3DCapture({
    geometry: sceneRequest,
    width: sceneSize.width,
    height: sceneSize.height,
    online,
    enabled: allow3D,
  })
  const capture3D = threeD.capture
  const use2DFallback = !allow3D || threeD.failed
  const { capture, failed } = useManeuverMapCapture({
    geometry: use2DFallback ? sceneRequest : null,
    width: sceneSize.width,
    height: sceneSize.height,
    online,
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
  const renderer = resolveJunctionSceneRenderer({
    hasScene: Boolean(sceneRequest),
    capture3D: Boolean(capture3D),
    capture2D: Boolean(capture),
    failed2D: failed,
  })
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
  const hasRealLanes = Boolean(candidate.lanes?.length)
  const sceneFrameClass =
    'relative min-h-0 flex-1 overflow-hidden rounded-xl border border-map-border/80 bg-[#e6e3db] shadow-[0_12px_28px_rgba(0,0,0,.22)]'

  return (
    <section
      data-testid="junction-view"
      data-kind={candidate.kind}
      data-fullscreen={fullscreen ? 'true' : 'false'}
      data-layout={layout}
      data-preview={preview ? 'true' : 'false'}
      aria-label={`${label}. ${distanceText}. ${candidate.instruction}`}
      className={`relative flex h-full min-h-0 w-full flex-col overflow-hidden bg-map-primary-strong text-map-text ${
        fullscreen && !preview ? 'pt-[12rem] sm:pt-[9.5rem]' : ''
      }`}
    >
      <header className="relative overflow-hidden border-b border-map-border/70 px-4 py-3.5 sm:px-5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_10%_-20%,rgba(242,194,0,0.22),transparent_46%),linear-gradient(115deg,rgba(92,113,134,0.16),transparent_45%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-16 size-44 rounded-full border border-mercedes-accent/10 bg-mercedes-accent/5 blur-2xl"
        />
        <div className="relative flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid size-14 shrink-0 place-items-center rounded-2xl border border-mercedes-accent/40 bg-gradient-to-br from-mercedes-accent/25 to-mercedes-accent/5 text-mercedes-accent shadow-[inset_0_1px_0_rgba(255,255,255,.18),0_8px_20px_rgba(0,0,0,.35)]">
              <ManeuverIcon name={iconNameFor(candidate)} size={30} />
            </span>
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-mercedes-accent">
                <Sparkles aria-hidden="true" size={12} />
                {t('junctionTitle')}
              </p>
              <h2 className="mt-0.5 truncate text-lg font-semibold leading-tight">
                {label}
                {exitLabel ? ` · ${exitLabel}` : ''}
              </h2>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full bg-mercedes-accent px-3 py-1 text-sm font-bold leading-none text-accent-contrast shadow-[0_4px_12px_rgba(242,194,0,.28)]">
                  {distanceText}
                </span>
                {candidate.instruction ? (
                  <p className="line-clamp-2 min-w-0 text-sm leading-snug text-map-muted">
                    {candidate.instruction}
                  </p>
                ) : null}
              </div>
            </div>
          </div>

          {!preview ? (
            <div className="relative flex shrink-0 items-center gap-2">
              {fullscreen ? (
                <>
                  {canExitFullscreen && onExitFullscreen ? (
                    <button
                      type="button"
                      onClick={onExitFullscreen}
                      aria-label={t('junctionExitFullscreen')}
                      title={t('junctionExitFullscreen')}
                      className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-map-border bg-map-primary/70 px-3 text-sm font-semibold text-map-text backdrop-blur transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                    >
                      <Minimize2 aria-hidden="true" size={19} />
                      <span className="hidden sm:inline">
                        {t('junctionExitFullscreen')}
                      </span>
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={onPeekMap}
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-mercedes-accent px-3 text-sm font-semibold text-accent-contrast shadow-[0_6px_16px_rgba(242,194,0,.25)] transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    <Map aria-hidden="true" size={19} />
                    {t('junctionMap')}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={onFullscreen}
                  aria-label={t('junctionFullscreen')}
                  title={t('junctionFullscreen')}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-map-border bg-map-primary/70 px-3 text-sm font-semibold text-map-text backdrop-blur transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  <Maximize2 aria-hidden="true" size={19} />
                  <span className="whitespace-nowrap">{t('junctionFullscreen')}</span>
                </button>
              )}
            </div>
          ) : null}
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-2.5 px-3 pb-3 pt-2 sm:px-4">
        <div
          ref={sceneFrameRef}
          data-testid="junction-scene-frame"
          data-renderer={renderer}
          className={sceneFrameClass}
        >
          {capture3D ? (
            <Maneuver3DScene
              capture={capture3D}
              label={candidate.instruction || label}
              vehicleDistance={vehicleDistanceAlong}
            />
          ) : capture ? (
            <ManeuverScene
              capture={capture}
              kind={candidate.kind}
              direction={candidate.direction}
              label={candidate.instruction || label}
              vehicleDistance={vehicleDistanceAlong}
              reduceMotion={reduceMotion}
            />
          ) : renderer === 'fallback' ? (
            <JunctionScene candidate={candidate} />
          ) : (
            <div
              aria-hidden="true"
              className="h-full w-full bg-[#e6e3db]"
              data-testid="junction-scene-loading"
            />
          )}
          <ManeuverProgressBar
            fraction={progressFraction}
            label={distanceText}
            reduceMotion={reduceMotion}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-xl ring-1 ring-inset ring-white/10"
          />
        </div>

        {candidate.kind === 'lanes' ? (
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-sm text-map-muted">
            <span className="inline-flex items-center gap-2">
              <span
                aria-hidden="true"
                className={`size-2.5 rounded-full ${LANE_STATE_DOT.recommended}`}
              />
              {t('junctionLaneRecommended')}
            </span>
            <span className="inline-flex items-center gap-2">
              <span
                aria-hidden="true"
                className={`size-2.5 rounded-full ${LANE_STATE_DOT.possible}`}
              />
              {t('junctionLanePossible')}
            </span>
            <span className="inline-flex items-center gap-2">
              <span
                aria-hidden="true"
                className={`grid size-3 place-items-center rounded-sm text-[10px] leading-none text-white ${LANE_STATE_DOT.invalid}`}
              >
                ×
              </span>
              {t('junctionLaneInvalid')}
            </span>
            {!hasRealLanes ? (
              <span className="basis-full text-center text-xs text-map-muted">
                {t('junctionLanesFallback')}
              </span>
            ) : null}
          </div>
        ) : null}

        {candidate.kind === 'tunnel' || candidate.kind === 'bridge' ? (
          <p className="truncate text-center text-sm text-map-muted">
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
