import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Boxes, LocateFixed, Signpost } from 'lucide-react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  route as requestRoute,
  traceRouteSurfaces,
  type ValhallaTraceEdge,
  type ValhallaTrip,
} from '@nortia/shared'
import { ErrorBoundary } from '@nortia/shared/errors'
import { useLocale } from '@nortia/shared/i18n'
import { errorReporter } from '../../lib/errorReporter'
import {
  ELEVATION_INTERVAL_METERS,
  VALHALLA_BASE_URL,
} from '../routing/constants'
import { localValhallaRouter } from '../routePacks/localValhalla'
import { BatteryNotice } from './BatteryNotice'
import { useMapPreferences } from '../map/MapPreferencesContext'
import { useOnlineStatus } from '../offline/useOnlineStatus'
import { JunctionView } from './JunctionView'
import {
  buildManeuverSceneGeometry,
  maneuverStage,
  nextManeuverStage,
  type ManeuverStage,
} from './maneuverMap'
import { expectedManeuverFrame } from './maneuverFrame'
import { prefetchLeadMeters, useManeuverPrefetch } from './useManeuverPrefetch'
import { OfflineBanner } from '../offline/OfflineBanner'
import { NavigationBottomBar } from './NavigationBottomBar'
import { NavigationLayout } from './NavigationLayout'
import { NavigationMap } from './NavigationMap'
import {
  NavigationPanel,
  type ArrivalParkingStatus,
} from './NavigationPanel'
import { OffRouteCard } from './OffRouteCard'
import { useParking } from '../parking/ParkingContext'
import { isNearParking, type ParkingPoint } from '../parking/parking'
import { RouteProgressBar } from './RouteProgressBar'
import { SpeedIndicator } from './SpeedIndicator'
import { buildSpeedLimits, speedLimitAt } from './speedLimit'
import { parseVehicleProfile } from '../vehicle/schema'
import { truckCostingOptions } from '../vehicle/types'
import {
  resolveJunctionCandidate,
  resolveJunctionLayout,
  type JunctionViewSettings,
} from './junctionView'
import { useJunctionViewPreferences } from './JunctionViewPreferencesContext'
import { useJunctionTrigger } from './useJunctionTrigger'
import {
  OFF_ROUTE_CHECK_INTERVAL_MS,
  buildNavigationRoute,
  buildNavigationSurfaces,
  canAutoRecalculate,
  getNavigationProgress,
  isOffRoute,
  remainingTripPoints,
  tripDestination,
  type NavigationMapView,
  type NavigationRoute,
} from './navigation'
import {
  clearNavigationSession,
  loadNavigationSession,
  saveNavigationSession,
  type NavigationSession,
} from './session'
import {
  useNavigationLocation,
  type NavigationPosition,
} from './useNavigationLocation'
import { useNavigationVoice } from './useNavigationVoice'
import { useWakeLock } from '../tracks/useWakeLock'

const MUTED_KEY = 'nortia.navigation.muted'
const PEEK_DURATION_MS = 3_000

function readMuted(): boolean {
  if (typeof window === 'undefined') return false

  try {
    return window.localStorage.getItem(MUTED_KEY) === '1'
  } catch {
    return false
  }
}

function NavigationExperience({ session }: { session: NavigationSession }) {
  const { t } = useTranslation('navigation')
  const navigate = useNavigate()
  const { locale } = useLocale()
  const [trip, setTrip] = useState<ValhallaTrip>(session.trip)
  const [mode] = useState(session.mode)
  const [is3D, setIs3D] = useState(true)
  const [following, setFollowing] = useState(true)
  const [northUp, setNorthUp] = useState(false)
  const [mapView, setMapView] = useState<NavigationMapView>(() => ({
    zoom: 16,
    latitude: trip.locations?.[0]?.lat ?? 0,
    bearing: 0,
  }))
  const [muted, setMuted] = useState(readMuted)
  const [batteryNotice, setBatteryNotice] = useState(true)
  const [offRoute, setOffRoute] = useState(false)
  const [recalculating, setRecalculating] = useState(false)
  const [recalcError, setRecalcError] = useState(false)
  const [arrived, setArrived] = useState(false)
  const [parkingStatus, setParkingStatus] =
    useState<ArrivalParkingStatus>('idle')
  const online = useOnlineStatus()
  const { resolvedMapStyle } = useMapPreferences()
  const [routeVersion, setRouteVersion] = useState(0)
  const [surfaceEdges, setSurfaceEdges] = useState<ValhallaTraceEdge[][]>([])
  const [expanded, setExpanded] = useState(false)
  const [peeking, setPeeking] = useState(false)
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window === 'undefined' ? 1024 : window.innerWidth,
  )
  const [viewportHeight, setViewportHeight] = useState(() =>
    typeof window === 'undefined' ? 768 : window.innerHeight,
  )
  const lastAutoAttemptRef = useRef<number | null>(null)
  const recalculatingRef = useRef(false)
  const progressRef = useRef<ReturnType<typeof getNavigationProgress> | null>(
    null,
  )
  const positionRef = useRef<NavigationPosition | null>(null)
  const recalculateRef = useRef<() => Promise<void>>(async () => {})
  const arrivedRef = useRef(false)
  const arrivedAnnouncedRef = useRef(false)
  const previousParkingRef = useRef<ParkingPoint | null>(null)
  const peekTimerRef = useRef<number | null>(null)

  const location = useNavigationLocation()
  const { parking, markParking, restoreParking, clearParking } = useParking()
  const navigationRoute = useMemo(() => buildNavigationRoute(trip), [trip])
  // Último avance sobre la ruta actual: evita saltar de tramo en cruces y vueltas.
  const lastMatchRef = useRef<{ route: NavigationRoute; along: number } | null>(
    null,
  )
  const progress = useMemo(() => {
    if (!navigationRoute || !location.position) return null
    const previous = lastMatchRef.current
    return getNavigationProgress(
      navigationRoute,
      location.position,
      location.heading,
      Date.now(),
      location.position.accuracy,
      previous?.route === navigationRoute ? previous.along : null,
    )
  }, [location.heading, location.position, navigationRoute])

  useEffect(() => {
    if (navigationRoute && progress) {
      lastMatchRef.current = {
        route: navigationRoute,
        along: progress.distanceAlong,
      }
    }
  }, [navigationRoute, progress])

  const arrivedNow = progress?.arrived ?? false
  const destination = useMemo(() => tripDestination(trip), [trip])
  const parkingDestination = Boolean(
    parking && destination && isNearParking(parking, destination),
  )
  const canMarkParking = Boolean(location.position ?? destination)

  useEffect(() => {
    if (arrivedNow) setArrived(true)
  }, [arrivedNow])

  useEffect(() => {
    arrivedRef.current = arrived
  }, [arrived])

  useEffect(() => {
    if (!arrived) return
    setOffRoute(false)
    setRecalcError(false)
  }, [arrived])

  const handleMarkParking = useCallback(() => {
    const source = location.position ?? destination
    if (!source) {
      setParkingStatus('error')
      return
    }

    previousParkingRef.current = parking
    const saved = markParking({
      latitude: source.lat,
      longitude: source.lng,
      ...(location.position &&
      Number.isFinite(location.position.accuracy)
        ? { accuracy: location.position.accuracy }
        : {}),
    })
    setParkingStatus(saved ? 'marked' : 'error')
  }, [destination, location.position, markParking, parking])

  const handleUndoParking = useCallback(() => {
    restoreParking(previousParkingRef.current)
    previousParkingRef.current = null
    setParkingStatus('idle')
  }, [restoreParking])

  const handleRemoveParking = useCallback(() => {
    if (!parking) return
    previousParkingRef.current = parking
    clearParking()
    setParkingStatus('removed')
  }, [clearParking, parking])

  const {
    mode: junctionMode,
    layout: junctionLayoutPreference,
    trigger,
    distanceM,
    duration,
    ready: junctionReady,
  } = useJunctionViewPreferences()

  const motorized = mode === 'car' || mode === 'truck'
  const needsRouteTraces =
    motorized || (junctionReady && junctionMode !== 'off')

  const junctionSettings = useMemo<JunctionViewSettings>(
    () => ({
      mode: junctionMode,
      layout: junctionLayoutPreference,
      trigger,
      distanceM,
      duration,
    }),
    [distanceM, duration, junctionLayoutPreference, junctionMode, trigger],
  )

  const voice = useNavigationVoice({
    language: session.language,
    muted,
    instruction: progress?.nextManeuver?.verbal,
    distance: progress?.distanceToNext ?? null,
    speed: location.position?.speed ?? null,
    maneuverId: progress?.nextManeuver?.id,
    routeKey: `${routeVersion}-${trip.summary.time}`,
    enabled: !arrived && !offRoute,
  })

  useEffect(() => {
    try {
      window.localStorage.setItem(MUTED_KEY, muted ? '1' : '0')
    } catch {
      // Si el navegador bloquea el almacenamiento, el botón sigue en memoria.
    }
  }, [muted])

  useEffect(() => {
    if (!batteryNotice) return

    const timer = window.setTimeout(() => setBatteryNotice(false), 10_000)
    return () => window.clearTimeout(timer)
  }, [batteryNotice])

  useEffect(() => {
    progressRef.current = progress
  }, [progress])

  useEffect(() => {
    positionRef.current = location.position
  }, [location.position])

  useEffect(() => {
    const onResize = () => {
      setViewportWidth(window.innerWidth)
      setViewportHeight(window.innerHeight)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    if (!progress || !location.position) return

    if (
      arrived ||
      progress.arrived ||
      !isOffRoute(progress.distanceFromRoute, location.position.accuracy)
    ) {
      setOffRoute(false)
    }
  }, [arrived, location.position, progress])

  // Cada 10 s comprobamos la distancia a la polilínea y recalculamos solo.
  useEffect(() => {
    const check = () => {
      const currentProgress = progressRef.current
      const currentPosition = positionRef.current

      if (
        !currentProgress ||
        !currentPosition ||
        currentProgress.arrived ||
        arrivedRef.current ||
        !isOffRoute(
          currentProgress.distanceFromRoute,
          currentPosition.accuracy,
        )
      ) {
        return
      }

      setOffRoute(true)

      if (canAutoRecalculate(lastAutoAttemptRef.current)) {
        lastAutoAttemptRef.current = Date.now()
        void recalculateRef.current()
      }
    }

    const timer = window.setInterval(check, OFF_ROUTE_CHECK_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [])

  // Límites, túneles, puentes y carriles reales: consulta local best-effort.
  useEffect(() => {
    if (!needsRouteTraces || trip.legs.length === 0) {
      setSurfaceEdges([])
      return
    }

    const controller = new AbortController()
    let active = true
    setSurfaceEdges([])

    void Promise.all(
      trip.legs.map((leg) =>
        traceRouteSurfaces(leg.shape, mode, {
          baseUrl: VALHALLA_BASE_URL,
          signal: controller.signal,
          timeoutMs: 4_000,
        })
          .then((result) => result.edges ?? [])
          .catch(() => [] as ValhallaTraceEdge[]),
      ),
    ).then((edges) => {
      if (active) setSurfaceEdges(edges)
    })

    return () => {
      active = false
      controller.abort()
    }
  }, [mode, needsRouteTraces, trip])

  const surfaces = useMemo(
    () =>
      navigationRoute
        ? buildNavigationSurfaces(navigationRoute, surfaceEdges)
        : [],
    [navigationRoute, surfaceEdges],
  )

  const speedLimits = useMemo(
    () =>
      motorized && navigationRoute
        ? buildSpeedLimits(navigationRoute, surfaceEdges)
        : [],
    [motorized, navigationRoute, surfaceEdges],
  )
  const speedLimit =
    progress && !offRoute
      ? speedLimitAt(speedLimits, progress.distanceAlong)
      : null

  const junctionActive = Boolean(progress) && !arrived && !offRoute
  const junction = useJunctionTrigger({
    progress,
    surfaces,
    settings: junctionSettings,
    ready: junctionReady,
    active: junctionActive,
  })

  const candidate = junction.candidate
  const candidateId = candidate?.id
  // Dentro de un túnel o puente se muestra entero: no hay etapas.
  const sceneScope =
    candidate?.distanceMode === 'ahead' ? `${candidate.id}:${routeVersion}` : null
  const stageRef = useRef<{ scope: string; stage: ManeuverStage } | null>(null)
  if (candidate && sceneScope) {
    const previous =
      stageRef.current?.scope === sceneScope ? stageRef.current.stage : null
    stageRef.current = {
      scope: sceneScope,
      stage: maneuverStage(candidate.distance, distanceM, previous),
    }
  } else {
    stageRef.current = null
  }
  const stage = stageRef.current?.stage ?? null
  const junctionScene = useMemo(
    () =>
      candidate && navigationRoute
        ? buildManeuverSceneGeometry(candidate, navigationRoute, stage, distanceM)
        : null,
    // La geometría solo depende de la maniobra, la ruta y la etapa; el avance
    // del GPS dentro de una etapa no vuelve a capturar el mapa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [candidateId, sceneScope, navigationRoute, stage, distanceM],
  )

  useEffect(() => {
    setExpanded(false)
    setPeeking(false)
    if (peekTimerRef.current !== null) {
      window.clearTimeout(peekTimerRef.current)
      peekTimerRef.current = null
    }
  }, [candidateId])

  useEffect(
    () => () => {
      if (peekTimerRef.current !== null) {
        window.clearTimeout(peekTimerRef.current)
      }
    },
    [],
  )

  const startPeek = useCallback(() => {
    if (peekTimerRef.current !== null) {
      window.clearTimeout(peekTimerRef.current)
    }

    setPeeking(true)
    peekTimerRef.current = window.setTimeout(() => {
      setPeeking(false)
      peekTimerRef.current = null
    }, PEEK_DURATION_MS)
  }, [])

  // Si la vista de una maniobra falla, se oculta y la navegación sigue.
  const [failedJunction, setFailedJunction] = useState<string | null>(null)
  const junctionVisible =
    junction.visible && !peeking && candidateId !== failedJunction
  const fullscreen =
    junctionVisible &&
    (junctionMode === 'fullscreen' || (junctionMode === 'split' && expanded))
  const mapControlsVisible = !fullscreen
  const canExitFullscreen = expanded && junctionMode === 'split'
  const layout = resolveJunctionLayout(
    junctionLayoutPreference,
    viewportWidth,
    viewportHeight,
  )
  const splitSideBySide =
    junctionVisible && !fullscreen && layout === 'side_by_side'

  // Prepara la siguiente captura: la primera etapa antes de abrir la vista y,
  // con la vista abierta, el acercamiento que viene después.
  const upcoming = useMemo(() => {
    if (
      !junctionReady ||
      !junctionActive ||
      junctionMode === 'off' ||
      trigger === 'manual'
    ) {
      return null
    }
    if (candidate) {
      const next = stage ? nextManeuverStage(stage) : null
      return next ? { candidate, stage: next } : null
    }
    const ahead = resolveJunctionCandidate(progress, surfaces, {
      ...junctionSettings,
      distanceM: distanceM + prefetchLeadMeters(location.position?.speed),
    })
    return ahead?.distanceMode === 'ahead'
      ? { candidate: ahead, stage: maneuverStage(distanceM, distanceM) }
      : null
  }, [
    candidate,
    distanceM,
    junctionActive,
    junctionMode,
    junctionReady,
    junctionSettings,
    location.position?.speed,
    progress,
    stage,
    surfaces,
    trigger,
  ])
  const upcomingScene = useMemo(
    () =>
      upcoming && navigationRoute
        ? buildManeuverSceneGeometry(
            upcoming.candidate,
            navigationRoute,
            upcoming.stage,
            distanceM,
          )
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [upcoming?.candidate.id, upcoming?.stage, navigationRoute, distanceM],
  )
  const upcomingFrame = expectedManeuverFrame({
    layout,
    fullscreen: candidate ? fullscreen : junctionMode === 'fullscreen',
    candidate: upcoming?.candidate ?? { kind: 'turn' },
    viewportWidth,
    viewportHeight,
  })
  useManeuverPrefetch({
    geometry: upcomingScene,
    ...upcomingFrame,
    online,
    night: resolvedMapStyle === 'dark',
  })

  useEffect(() => {
    if (!arrived || arrivedAnnouncedRef.current) return
    arrivedAnnouncedRef.current = true

    if (muted) return
    void voice.speakArrival()
  }, [arrived, muted, voice.speakArrival])

  // Con la pantalla apagada el navegador deja de dar la ubicación.
  useWakeLock(true, !arrived)

  const recalculateAbortRef = useRef<AbortController | null>(null)
  useEffect(() => () => recalculateAbortRef.current?.abort(), [])

  const handleEnd = useCallback(() => {
    // Un recálculo en curso no debe revivir la sesión que se cierra.
    recalculateAbortRef.current?.abort()
    clearNavigationSession()
    voice.stop()
    navigate('/map', { replace: true })
  }, [navigate, voice])

  const handleRecalculate = useCallback(async () => {
    if (!location.position || recalculatingRef.current) return

    recalculatingRef.current = true
    setRecalculating(true)
    setRecalcError(false)

    const points = remainingTripPoints(
      trip,
      progress?.legIndex ?? 0,
      location.position,
    )

    if (points.length < 2) {
      recalculatingRef.current = false
      setRecalcError(true)
      setRecalculating(false)
      return
    }

    const vehicleProfile = parseVehicleProfile(session.vehicleProfile)
    const truck =
      mode === 'truck' ? truckCostingOptions(vehicleProfile) : undefined

    const controller = new AbortController()
    recalculateAbortRef.current = controller

    try {
      const response = await requestRoute(points, mode, {
        signal: controller.signal,
        baseUrl: VALHALLA_BASE_URL,
        localRouter: localValhallaRouter,
        language: session.language,
        units: 'kilometers',
        turnLanes: true,
        ...(session.departAt ? { dateTime: session.departAt } : {}),
        ...(mode === 'car' || mode === 'truck'
          ? {}
          : { elevationInterval: ELEVATION_INTERVAL_METERS }),
        ...(truck ? { costingOptions: { truck } } : {}),
        timeoutMs: 30_000,
      })

      if (controller.signal.aborted) return

      setTrip(response.trip)
      saveNavigationSession({
        ...session,
        trip: response.trip,
        createdAt: Date.now(),
      })
      lastAutoAttemptRef.current = null
      arrivedAnnouncedRef.current = false
      arrivedRef.current = false
      setArrived(false)
      setParkingStatus('idle')
      previousParkingRef.current = null
      setOffRoute(false)
      setRecalcError(false)
      setFollowing(true)
      setNorthUp(false)
      setRouteVersion((current) => current + 1)
    } catch {
      if (!controller.signal.aborted) setRecalcError(true)
    } finally {
      recalculatingRef.current = false
      if (!controller.signal.aborted) setRecalculating(false)
    }
  }, [location.position, mode, progress?.legIndex, session, trip])

  useEffect(() => {
    recalculateRef.current = handleRecalculate
  }, [handleRecalculate])

  return (
    <NavigationLayout
      gpsMode={location.gpsMode}
      mode={mode}
      layout={layout}
      fullscreen={fullscreen}
      junctionVisible={junctionVisible}
      map={
        <NavigationMap
          trip={trip}
          mode={mode}
          position={location.position}
          heading={location.heading ?? progress?.heading ?? null}
          is3D={is3D}
          following={following}
          northUp={northUp}
          arrived={arrived}
          finishLabel={t('finishFlagLabel')}
          routeProgress={progress?.progress ?? 0}
          routeEdges={surfaceEdges}
          onUserMove={() => setFollowing(false)}
          onViewChange={setMapView}
        />
      }
      junction={
        junction.candidate ? (
          <ErrorBoundary
            key={junction.candidate.id}
            fallback={null}
            onError={(error, componentStack) => {
              setFailedJunction(candidateId ?? null)
              errorReporter.capture(error, componentStack)
            }}
          >
            <JunctionView
              candidate={junction.candidate}
              fullscreen={fullscreen}
              layout={layout}
              canExitFullscreen={canExitFullscreen}
              onFullscreen={() => setExpanded(true)}
              onPeekMap={startPeek}
              onExitFullscreen={() => setExpanded(false)}
              sceneRequest={junctionScene}
              vehicleDistanceAlong={progress?.distanceAlong ?? null}
              vehicleAccuracy={location.position?.accuracy ?? null}
              initialDistance={junction.initialDistance}
              following={
                junction.candidate.maneuver?.id === progress?.nextManeuver?.id
                  ? progress?.followingManeuver
                  : null
              }
            />
          </ErrorBoundary>
        ) : null
      }
      footer={
        <NavigationBottomBar
          progress={progress}
          arrived={arrived}
          language={locale}
          gpsMode={location.gpsMode}
          muted={muted}
          voiceSupported={voice.supported}
          onToggleMuted={() => setMuted((current) => !current)}
          onEnd={handleEnd}
          view={mapView}
          northUp={northUp}
          onToggleNorth={() => setNorthUp((current) => !current)}
        />
      }
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 z-30">
        <RouteProgressBar progress={progress?.progress ?? 0} />
      </div>

      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-20 flex justify-center px-2.5 pt-[calc(var(--nortia-safe-top)+0.5rem)] [@media(min-width:640px)_and_(min-height:541px)]:justify-start [@media(min-width:640px)_and_(min-height:541px)]:p-4"
        style={
          splitSideBySide
            ? { paddingRight: 'calc(34% + 1rem)' }
            : undefined
        }
      >
        <div className="pointer-events-auto w-full max-w-md [@media(min-width:640px)_and_(min-height:541px)]:max-w-xl">
          <NavigationPanel
            progress={progress}
            arrived={arrived}
            locationError={location.error}
            onRetryLocation={location.retry}
            parkingStatus={parkingStatus}
            parkingDestination={parkingDestination}
            canMarkParking={canMarkParking}
            onMarkParking={handleMarkParking}
            onUndoParking={handleUndoParking}
            onRemoveParking={handleRemoveParking}
          />
          {batteryNotice ? (
            <div className="mt-1.5">
              <BatteryNotice onClose={() => setBatteryNotice(false)} />
            </div>
          ) : null}
          <OfflineBanner className="mt-2" />
        </div>
      </div>

      {mapControlsVisible && motorized && !arrived ? (
        <div className="pointer-events-none absolute left-3 top-1/2 z-20 -translate-y-1/2 [@media(min-width:640px)_and_(min-height:541px)]:left-4">
          <SpeedIndicator position={location.position} limit={speedLimit} />
        </div>
      ) : null}

      {mapControlsVisible ? (
        <div
          className="absolute right-3 top-1/2 z-20 flex -translate-y-1/2 flex-col gap-2 [@media(min-width:640px)_and_(min-height:541px)]:right-4"
          style={
            splitSideBySide
              ? { right: 'calc(34% + 1rem)' }
              : undefined
          }
        >
          <button
            type="button"
            onClick={() => {
              setIs3D((current) => !current)
              setNorthUp(false)
            }}
            aria-pressed={is3D}
            aria-label={is3D ? t('view2D') : t('view3D')}
            title={is3D ? t('view2D') : t('view3D')}
            className="grid min-h-12 min-w-12 place-items-center rounded-xl border border-map-border bg-map-primary-strong/95 px-2 text-sm font-semibold text-map-text shadow-panel transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <Boxes aria-hidden="true" size={20} />
            <span className="mt-0.5 text-xs">{is3D ? '2D' : '3D'}</span>
          </button>

          {!following ? (
            <button
              type="button"
              onClick={() => {
                setFollowing(true)
                setNorthUp(false)
              }}
              className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-mercedes-accent px-3 text-sm font-semibold text-accent-contrast shadow-panel transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <LocateFixed aria-hidden="true" size={20} />
              {t('follow')}
            </button>
          ) : null}

          {junction.manualAvailable && !junction.visible ? (
            <button
              type="button"
              onClick={junction.openManual}
              aria-label={t('junctionOpen')}
              title={t('junctionOpen')}
              className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-mercedes-accent bg-map-primary-strong/95 px-3 text-sm font-semibold text-mercedes-accent shadow-panel transition-colors hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <Signpost aria-hidden="true" size={20} />
              <span className="hidden sm:inline">{t('junctionOpen')}</span>
            </button>
          ) : null}
        </div>
      ) : null}

      {!fullscreen ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex flex-col items-center gap-2 px-3">
          {offRoute && !arrived ? (
            <div className="pointer-events-auto flex w-full justify-center">
              <OffRouteCard
                recalculating={recalculating}
                error={recalcError}
                onRecalculate={() => {
                  void handleRecalculate()
                }}
              />
            </div>
          ) : null}
        </div>
      ) : null}
    </NavigationLayout>
  )
}

export function NavigationPage() {
  const [session] = useState<NavigationSession | null>(() =>
    loadNavigationSession(),
  )

  if (!session) {
    return <Navigate to="/map" replace />
  }

  return <NavigationExperience session={session} />
}
