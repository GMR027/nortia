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
import { useLocale } from '@nortia/shared/i18n'
import {
  ELEVATION_INTERVAL_METERS,
  VALHALLA_BASE_URL,
} from '../routing/constants'
import { BatteryNotice } from './BatteryNotice'
import { JunctionView } from './JunctionView'
import { NavigationBottomBar } from './NavigationBottomBar'
import { NavigationLayout } from './NavigationLayout'
import { NavigationMap } from './NavigationMap'
import { NavigationPanel } from './NavigationPanel'
import { OffRouteCard } from './OffRouteCard'
import { RouteProgressBar } from './RouteProgressBar'
import { parseVehicleProfile } from '../vehicle/schema'
import { truckCostingOptions } from '../vehicle/types'
import {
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
  const [muted, setMuted] = useState(readMuted)
  const [batteryNotice, setBatteryNotice] = useState(true)
  const [offRoute, setOffRoute] = useState(false)
  const [recalculating, setRecalculating] = useState(false)
  const [recalcError, setRecalcError] = useState(false)
  const [routeVersion, setRouteVersion] = useState(0)
  const [surfaceEdges, setSurfaceEdges] = useState<ValhallaTraceEdge[][]>([])
  const [expanded, setExpanded] = useState(false)
  const [peeking, setPeeking] = useState(false)
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window === 'undefined' ? 1024 : window.innerWidth,
  )
  const lastAutoAttemptRef = useRef<number | null>(null)
  const recalculatingRef = useRef(false)
  const progressRef = useRef<ReturnType<typeof getNavigationProgress> | null>(
    null,
  )
  const positionRef = useRef<NavigationPosition | null>(null)
  const recalculateRef = useRef<() => Promise<void>>(async () => {})
  const arrivedAnnouncedRef = useRef(false)
  const peekTimerRef = useRef<number | null>(null)

  const location = useNavigationLocation()
  const navigationRoute = useMemo(() => buildNavigationRoute(trip), [trip])
  const progress = useMemo(
    () =>
      navigationRoute && location.position
        ? getNavigationProgress(
            navigationRoute,
            location.position,
            location.heading,
          )
        : null,
    [location.heading, location.position, navigationRoute],
  )
  const arrived = progress?.arrived ?? false

  const {
    mode: junctionMode,
    layout: junctionLayoutPreference,
    trigger,
    distanceM,
    duration,
    ready: junctionReady,
  } = useJunctionViewPreferences()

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
    const onResize = () => setViewportWidth(window.innerWidth)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    if (!progress || !location.position) return

    if (!isOffRoute(progress.distanceFromRoute, location.position.accuracy)) {
      setOffRoute(false)
    }
  }, [location.position, progress])

  // Cada 10 s comprobamos la distancia a la polilínea y recalculamos solo.
  useEffect(() => {
    const check = () => {
      const currentProgress = progressRef.current
      const currentPosition = positionRef.current

      if (
        !currentProgress ||
        !currentPosition ||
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

  // Túneles y puentes: consulta local best-effort, nunca bloquea la ruta.
  useEffect(() => {
    if (!junctionReady || junctionMode === 'off' || trip.legs.length === 0) {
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
  }, [junctionMode, junctionReady, mode, trip])

  const surfaces = useMemo(
    () =>
      navigationRoute
        ? buildNavigationSurfaces(navigationRoute, surfaceEdges)
        : [],
    [navigationRoute, surfaceEdges],
  )

  const junctionActive =
    Boolean(progress) && !arrived && !offRoute && !location.error
  const junction = useJunctionTrigger({
    progress,
    surfaces,
    settings: junctionSettings,
    ready: junctionReady,
    active: junctionActive,
  })

  const candidateId = junction.candidate?.id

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

  const junctionVisible = junction.visible && !peeking
  const fullscreen =
    junctionVisible &&
    (junctionMode === 'fullscreen' || (junctionMode === 'split' && expanded))
  const mapControlsVisible = !fullscreen
  const canExitFullscreen = expanded && junctionMode === 'split'
  const layout = resolveJunctionLayout(junctionLayoutPreference, viewportWidth)

  useEffect(() => {
    if (!arrived || arrivedAnnouncedRef.current) return
    arrivedAnnouncedRef.current = true

    if (
      muted ||
      typeof window === 'undefined' ||
      !('speechSynthesis' in window)
    ) {
      return
    }

    const utterance = new SpeechSynthesisUtterance(t('arrivedVoice'))
    utterance.lang = session.language === 'es' ? 'es-MX' : 'en-US'
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(utterance)
  }, [arrived, muted, session.language, t])

  const handleEnd = useCallback(() => {
    clearNavigationSession()
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
    navigate('/map', { replace: true })
  }, [navigate])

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

    try {
      const response = await requestRoute(points, mode, {
        baseUrl: VALHALLA_BASE_URL,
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

      setTrip(response.trip)
      saveNavigationSession({
        ...session,
        trip: response.trip,
        createdAt: Date.now(),
      })
      lastAutoAttemptRef.current = null
      arrivedAnnouncedRef.current = false
      setOffRoute(false)
      setRecalcError(false)
      setFollowing(true)
      setRouteVersion((current) => current + 1)
    } catch {
      setRecalcError(true)
    } finally {
      recalculatingRef.current = false
      setRecalculating(false)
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
          onUserMove={() => setFollowing(false)}
        />
      }
      junction={
        junction.candidate ? (
          <JunctionView
            candidate={junction.candidate}
            fullscreen={fullscreen}
            layout={layout}
            canExitFullscreen={canExitFullscreen}
            onFullscreen={() => setExpanded(true)}
            onPeekMap={startPeek}
            onExitFullscreen={() => setExpanded(false)}
          />
        ) : null
      }
      footer={
        <NavigationBottomBar
          progress={progress}
          language={locale}
          gpsMode={location.gpsMode}
          muted={muted}
          voiceSupported={voice.supported}
          onToggleMuted={() => setMuted((current) => !current)}
          onEnd={handleEnd}
        />
      }
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 z-30 pt-[env(safe-area-inset-top)]">
        <RouteProgressBar progress={progress?.progress ?? 0} />
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex justify-center px-3 pt-[calc(env(safe-area-inset-top)+1rem)] sm:justify-start sm:p-4">
        <div className="pointer-events-auto w-full max-w-xl">
          <NavigationPanel
            progress={progress}
            arrived={arrived}
            locationError={location.error}
            onRetryLocation={location.retry}
          />
        </div>
      </div>

      {mapControlsVisible ? (
        <div className="absolute right-3 top-1/2 z-20 flex -translate-y-1/2 flex-col gap-2 sm:right-4">
          <button
            type="button"
            onClick={() => setIs3D((current) => !current)}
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
              onClick={() => setFollowing(true)}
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
          {batteryNotice ? (
            <div className="pointer-events-auto w-full max-w-lg">
              <BatteryNotice onClose={() => setBatteryNotice(false)} />
            </div>
          ) : null}

          {offRoute ? (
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
