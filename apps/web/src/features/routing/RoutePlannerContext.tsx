import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import {
  formatLocalDateTime,
  optimizedRoute,
  route,
  totalAscent,
  ValhallaError,
  type ActiveTravelMode,
  type RoutePoint,
} from '@nortia/shared'
import { useLocale } from '@nortia/shared/i18n'
import {
  useMap,
  type SelectedPoint,
} from '../map/MapContext'
import {
  ELEVATION_INTERVAL_METERS,
  MAX_ROUTE_POINTS,
  VALHALLA_BASE_URL,
} from './constants'
import { reversePlace } from './nominatim'
import { saveNavigationSession } from '../navigation/session'
import { useUserPreferences } from '../settings/UserPreferencesContext'
import { useVehicleProfile } from '../vehicle/useVehicleProfile'
import { localValhallaRouter } from '../routePacks/localValhalla'
import {
  trackRouteStops,
  type TrackGeometrySource,
} from '../tracks/trackGeometry'
import { readTravelMode, writeTravelMode } from '../vehicle/unit'
import {
  ebikeRangeWarning,
  hasTruckProfile as profileHasTruck,
  truckCostingOptions,
  type EbikeRangeWarning,
  type VehicleProfile,
} from '../vehicle/types'
import type {
  PlannerError,
  PlannerStatus,
  PlannerStop,
  RouteCandidate,
  StopSlot,
} from './types'

type RoutePlannerContextValue = {
  open: boolean
  openPlanner: () => void
  openRouteTo: (
    point: PlannerStop,
    options?: { mode?: ActiveTravelMode },
  ) => void
  openTrackRoute: (
    track: TrackGeometrySource & { mode?: string | null },
  ) => boolean
  closePlanner: () => void
  slots: StopSlot[]
  points: PlannerStop[]
  canCalculate: boolean
  locatingOriginId: string | null
  addStop: () => void
  removeStop: (id: string) => void
  setStopQuery: (id: string, query: string) => void
  selectStop: (id: string, point: PlannerStop) => void
  locateStop: (id: string) => void
  mode: ActiveTravelMode
  setMode: (mode: ActiveTravelMode) => void
  avoidTolls: boolean
  setAvoidTolls: (value: boolean) => void
  avoidHighways: boolean
  setAvoidHighways: (value: boolean) => void
  keepOrder: boolean
  setKeepOrder: (value: boolean) => void
  pickingStopId: string | null
  pickOnMap: (id: string) => void
  cancelPicking: () => void
  calculate: () => void
  startNavigation: () => void
  clear: () => void
  candidates: RouteCandidate[]
  selectedIndex: number
  selectCandidate: (index: number) => void
  status: PlannerStatus
  error: PlannerError | null
  optimized: boolean
  hasRoute: boolean
  vehicleProfile: VehicleProfile
  truckConfigured: boolean
  ebikeWarning: EbikeRangeWarning
}

const RoutePlannerContext = createContext<RoutePlannerContextValue | null>(null)

function makeId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }

  return `slot-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function createInitialSlots(): StopSlot[] {
  return [
    { id: makeId(), role: 'origin', query: '', point: null },
    { id: makeId(), role: 'destination', query: '', point: null },
  ]
}

export function RoutePlannerProvider({ children }: { children: ReactNode }) {
  const { map, clickInterceptorRef } = useMap()
  const { locale } = useLocale()
  const { t } = useTranslation('routing')
  const navigate = useNavigate()
  const {
    profile: vehicleProfile,
    loading: vehicleProfileLoading,
  } = useVehicleProfile()
  const { preferences, updatePreferences } = useUserPreferences()
  const [open, setOpen] = useState(false)
  const [slots, setSlots] = useState<StopSlot[]>(createInitialSlots)
  const [locatingOriginId, setLocatingOriginId] = useState<string | null>(null)
  const [mode, setModeState] = useState<ActiveTravelMode>(() =>
    readTravelMode('walk'),
  )
  const setMode = useCallback((next: ActiveTravelMode) => {
    writeTravelMode(next)
    setModeState(next)
  }, [])
  const [avoidTolls, setAvoidTolls] = useState(false)
  const [avoidHighways, setAvoidHighways] = useState(false)
  const [keepOrder, setKeepOrder] = useState(false)
  const [pickingStopId, setPickingStopId] = useState<string | null>(null)
  const [candidates, setCandidates] = useState<RouteCandidate[]>([])
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [status, setStatus] = useState<PlannerStatus>('idle')
  const [error, setError] = useState<PlannerError | null>(null)
  const [optimized, setOptimized] = useState(false)

  const requestIdRef = useRef(0)
  const controllerRef = useRef<AbortController | null>(null)
  const hasRouteRef = useRef(false)
  const pendingCalculationRef = useRef(false)
  const pendingAutoCalculateRef = useRef(false)
  const locatingOriginRef = useRef<string | null>(null)
  const locationRequestRef = useRef(0)
  const vehicleProfileLoadingRef = useRef(vehicleProfileLoading)
  vehicleProfileLoadingRef.current = vehicleProfileLoading

  const points = useMemo(
    () =>
      slots
        .map((slot) => slot.point)
        .filter((point): point is PlannerStop => point !== null),
    [slots],
  )

  const canCalculate = slots.length >= 2 && points.length === slots.length

  const pointSignature = points
    .map((point) => `${point.lat.toFixed(6)},${point.lng.toFixed(6)}`)
    .join('|')

  const runCalculation = useCallback(async () => {
    if (!canCalculate) return

    // El camión y el ebici necesitan el perfil. Si todavía está cargando,
    // esperamos a que llegue y recalculamos una sola vez.
    if (
      (mode === 'truck' || mode === 'ebike') &&
      vehicleProfileLoadingRef.current
    ) {
      pendingCalculationRef.current = true
      return
    }

    const routePoints: RoutePoint[] = slots
      .map((slot) => slot.point)
      .filter((point): point is PlannerStop => point !== null)
      .map((point) => ({
        lat: point.lat,
        lng: point.lng,
        name: point.label,
      }))

    if (routePoints.length !== slots.length) return

    // El camión respeta el orden manual: su costing no se usa con TSP.
    // Sin conexión no hay optimizador local: se respeta el orden de las paradas.
    const offline =
      typeof navigator !== 'undefined' && navigator.onLine === false
    const isOptimized =
      routePoints.length >= 3 &&
      !keepOrder &&
      mode !== 'truck' &&
      !offline
    const controller = new AbortController()
    controllerRef.current?.abort()
    controllerRef.current = controller
    const requestId = requestIdRef.current + 1
    requestIdRef.current = requestId

    setStatus('loading')
    setError(null)

    const avoidOptions: Record<string, number> = {}
    if (avoidTolls) avoidOptions.use_tolls = 0
    if (avoidHighways) avoidOptions.use_highways = 0

    const costingOptions: Record<string, Record<string, unknown>> = {}

    if (
      (mode === 'car' || mode === 'truck') &&
      Object.keys(avoidOptions).length > 0
    ) {
      costingOptions[mode === 'truck' ? 'truck' : 'auto'] = avoidOptions
    }

    if (mode === 'truck') {
      const truck = truckCostingOptions(vehicleProfile)
      if (truck) {
        costingOptions.truck = {
          ...costingOptions.truck,
          ...truck,
        }
      }
    }

    const supportsElevation = mode !== 'car' && mode !== 'truck'

    const options = {
      baseUrl: VALHALLA_BASE_URL,
      localRouter: localValhallaRouter,
      language: locale,
      units: 'kilometers' as const,
      signal: controller.signal,
      turnLanes: true,
      dateTime: formatLocalDateTime(),
      ...(supportsElevation
        ? { elevationInterval: ELEVATION_INTERVAL_METERS }
        : {}),
      ...(routePoints.length === 2 && mode === 'car'
        ? { alternates: 2 }
        : {}),
      ...(Object.keys(costingOptions).length > 0 ? { costingOptions } : {}),
    }

    try {
      const response = isOptimized
        ? await optimizedRoute(routePoints, mode, options)
        : await route(routePoints, mode, options)

      if (requestId !== requestIdRef.current) return

      const trips = [
        response.trip,
        ...(response.alternates?.map((alternate) => alternate.trip) ?? []),
      ]

      setCandidates(
        trips.map((trip) => ({ trip, ascent: totalAscent(trip) })),
      )
      setSelectedIndex(0)
      setOptimized(isOptimized)
      setStatus('ready')
      hasRouteRef.current = true
    } catch (problem) {
      if (requestId !== requestIdRef.current) return
      if (problem instanceof ValhallaError && problem.code === 'cancelled') {
        return
      }

      setCandidates([])
      setSelectedIndex(0)
      setOptimized(false)
      setStatus('error')
      hasRouteRef.current = false

      if (problem instanceof ValhallaError && problem.code === 'noRoute') {
        setError('noRoute')
      } else if (
        problem instanceof ValhallaError &&
        problem.code === 'offlineMissingPack'
      ) {
        setError('offlineMissingPack')
      } else if (
        problem instanceof ValhallaError &&
        (problem.code === 'unavailable' || problem.code === 'timeout')
      ) {
        setError('routeUnavailable')
      } else {
        setError('routeError')
      }
    }
  }, [
    avoidHighways,
    avoidTolls,
    canCalculate,
    keepOrder,
    locale,
    mode,
    slots,
    vehicleProfile,
  ])

  const calculate = useCallback(() => {
    void runCalculation()
  }, [runCalculation])

  const calculateRef = useRef(calculate)
  calculateRef.current = calculate

  useEffect(() => {
    if (vehicleProfileLoading || !pendingCalculationRef.current) return

    pendingCalculationRef.current = false
    calculateRef.current()
  }, [vehicleProfileLoading])

  const handleMapPick = useCallback(
    (slotId: string, point: SelectedPoint) => {
      const picked: PlannerStop = {
        id: `map-${point.latitude.toFixed(5)}-${point.longitude.toFixed(5)}`,
        label: t('mapPoint'),
        detail: `${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)}`,
        lat: point.latitude,
        lng: point.longitude,
      }

      setSlots((current) =>
        current.map((slot) =>
          slot.id === slotId
            ? { ...slot, point: picked, query: picked.label }
            : slot,
        ),
      )
      setPickingStopId(null)

      void reversePlace(point.latitude, point.longitude, {
        language: locale,
      })
        .then((result) => {
          if (!result) return

          setSlots((current) =>
            current.map((slot) => {
              if (
                slot.id !== slotId ||
                !slot.point ||
                slot.point.lat !== point.latitude ||
                slot.point.lng !== point.longitude
              ) {
                return slot
              }

              const updated: PlannerStop = {
                ...slot.point,
                label: result.label,
                ...(result.detail ? { detail: result.detail } : {}),
              }

              return { ...slot, point: updated, query: updated.label }
            }),
          )
        })
        .catch(() => {
          // Si falla, el punto conserva las coordenadas.
        })
    },
    [locale, t],
  )

  useEffect(() => {
    if (!pickingStopId) return

    const canvas = map?.getCanvas()
    const previousCursor = canvas?.style.cursor

    if (canvas) canvas.style.cursor = 'crosshair'

    clickInterceptorRef.current = (point) => {
      handleMapPick(pickingStopId, point)
      return true
    }

    return () => {
      clickInterceptorRef.current = null
      if (canvas) canvas.style.cursor = previousCursor ?? ''
    }
  }, [clickInterceptorRef, handleMapPick, map, pickingStopId])

  useEffect(() => {
    if (!hasRouteRef.current || !canCalculate) return

    const timer = setTimeout(() => {
      calculateRef.current()
    }, 350)

    return () => clearTimeout(timer)
  }, [
    avoidHighways,
    avoidTolls,
    canCalculate,
    keepOrder,
    mode,
    pointSignature,
    vehicleProfile,
  ])

  // Al abrir una ruta desde un lugar, esperamos a que el origen esté listo
  // (ubicación actual o punto elegido) y calculamos sin pedir otro toque.
  useEffect(() => {
    if (!pendingAutoCalculateRef.current || !canCalculate) return

    pendingAutoCalculateRef.current = false
    calculateRef.current()
  }, [canCalculate, pointSignature])

  useEffect(
    () => () => {
      controllerRef.current?.abort()
      locationRequestRef.current += 1
    },
    [],
  )

  const addStop = useCallback(() => {
    setSlots((current) => {
      if (current.length >= MAX_ROUTE_POINTS) return current

      const destination = current[current.length - 1]
      return [
        ...current.slice(0, -1),
        { id: makeId(), role: 'stop' as const, query: '', point: null },
        destination,
      ]
    })
  }, [])

  const cancelLocating = useCallback(() => {
    locationRequestRef.current += 1
    locatingOriginRef.current = null
    setLocatingOriginId(null)
  }, [])

  const removeStop = useCallback((id: string) => {
    setSlots((current) =>
      current.filter((slot) => slot.id !== id || slot.role !== 'stop'),
    )
    setPickingStopId((current) => (current === id ? null : current))
  }, [])

  const setStopQuery = useCallback(
    (id: string, query: string) => {
      if (id === locatingOriginRef.current) cancelLocating()

      setSlots((current) =>
        current.map((slot) =>
          slot.id === id
            ? {
                ...slot,
                query,
                point: slot.point?.label === query ? slot.point : null,
              }
            : slot,
        ),
      )
    },
    [cancelLocating],
  )

  const selectStop = useCallback(
    (id: string, point: PlannerStop) => {
      if (id === locatingOriginRef.current) cancelLocating()

      setSlots((current) =>
        current.map((slot) =>
          slot.id === id ? { ...slot, point, query: point.label } : slot,
        ),
      )

      if (map) {
        map.flyTo({
          center: [point.lng, point.lat],
          zoom: Math.max(map.getZoom(), 14),
          duration: 650,
        })
      }
    },
    [cancelLocating, map],
  )

  const selectCandidate = useCallback(
    (index: number) => {
      setSelectedIndex((current) => {
        if (index < 0 || index >= candidates.length) return current
        return index
      })
    },
    [candidates.length],
  )

  const clear = useCallback(() => {
    requestIdRef.current += 1
    controllerRef.current?.abort()
    cancelLocating()
    pendingAutoCalculateRef.current = false
    setSlots(createInitialSlots())
    setPickingStopId(null)
    setCandidates([])
    setSelectedIndex(0)
    setStatus('idle')
    setError(null)
    setOptimized(false)
    hasRouteRef.current = false
  }, [cancelLocating])

  const pickOnMap = useCallback(
    (id: string) => {
      if (id === locatingOriginRef.current) cancelLocating()
      setPickingStopId(id)
    },
    [cancelLocating],
  )

  const cancelPicking = useCallback(() => {
    setPickingStopId(null)
  }, [])

  const startNavigation = useCallback(() => {
    const candidate = candidates[selectedIndex]
    if (!candidate) return

    saveNavigationSession({
      trip: candidate.trip,
      mode,
      language: locale,
      stops: points,
      vehicleProfile,
      departAt: formatLocalDateTime(),
      createdAt: Date.now(),
    })
    navigate('/navigate')
  }, [
    candidates,
    locale,
    mode,
    navigate,
    points,
    selectedIndex,
    vehicleProfile,
  ])

  const openPlanner = useCallback(() => setOpen(true), [])

  /**
   * Rellena una parada (normalmente el origen) con la ubicación actual. Se
   * lanza dentro del gesto del usuario para que el navegador permita el GPS.
   * Si falla, la parada queda libre para escribirla o marcarla en el mapa.
   */
  const locateStop = useCallback(
    (slotId: string) => {
      locationRequestRef.current += 1
      const requestId = locationRequestRef.current
      locatingOriginRef.current = slotId
      setLocatingOriginId(slotId)

      const stop = () => {
        if (requestId !== locationRequestRef.current) return
        locatingOriginRef.current = null
        setLocatingOriginId(null)
      }

      if (!preferences.locationConsent) {
        stop()
        return
      }

      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        stop()
        return
      }

      try {
        navigator.geolocation.getCurrentPosition(
          (result) => {
            if (requestId !== locationRequestRef.current) return

            const { latitude, longitude } = result.coords
            const origin: PlannerStop = {
              id: `current-${latitude.toFixed(5)}-${longitude.toFixed(5)}`,
              label: t('myLocation'),
              detail: `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`,
              lat: latitude,
              lng: longitude,
            }

            setSlots((current) =>
              current.map((slot) =>
                slot.id === slotId
                  ? { ...slot, point: origin, query: origin.label }
                  : slot,
              ),
            )
            locatingOriginRef.current = null
            setLocatingOriginId(null)
            if (map) {
              map.easeTo({
                center: [longitude, latitude],
                zoom: Math.max(map.getZoom(), 14),
                duration: 650,
              })
            }
          },
          (problem) => {
            if (requestId !== locationRequestRef.current) return

            stop()
            if (problem.code === problem.PERMISSION_DENIED) {
              void updatePreferences({ locationConsent: false })
            }
          },
          { enableHighAccuracy: true, maximumAge: 0, timeout: 15_000 },
        )
      } catch {
        stop()
      }
    },
    [map, preferences.locationConsent, t, updatePreferences],
  )

  const openRouteTo = useCallback(
    (point: PlannerStop, options?: { mode?: ActiveTravelMode }) => {
      requestIdRef.current += 1
      controllerRef.current?.abort()
      hasRouteRef.current = false

      if (options?.mode) setMode(options.mode)

      const originId = makeId()
      setSlots([
        { id: originId, role: 'origin', query: '', point: null },
        {
          id: makeId(),
          role: 'destination',
          query: point.label,
          point,
        },
      ])
      setPickingStopId(null)
      setCandidates([])
      setSelectedIndex(0)
      setStatus('idle')
      setError(null)
      setOptimized(false)
      pendingAutoCalculateRef.current = true
      setOpen(true)
      locateStop(originId)
    },
    [locateStop, setMode],
  )

  const openTrackRoute = useCallback(
    (track: TrackGeometrySource & { mode?: string | null }) => {
      const routeStops = trackRouteStops(
        track,
        Math.max(0, MAX_ROUTE_POINTS - 2),
      )
      if (!routeStops) return false

      requestIdRef.current += 1
      controllerRef.current?.abort()
      hasRouteRef.current = false
      cancelLocating()

      if (
        track.mode === 'walk' ||
        track.mode === 'bike' ||
        track.mode === 'car' ||
        track.mode === 'truck' ||
        track.mode === 'ebike'
      ) {
        setMode(track.mode)
      }

      const stopPoints = [
        routeStops.origin,
        ...routeStops.stops,
        routeStops.destination,
      ]
      const nextSlots: StopSlot[] = stopPoints.map((stop, index) => {
        const role: StopSlot['role'] =
          index === 0
            ? 'origin'
            : index === stopPoints.length - 1
              ? 'destination'
              : 'stop'
        const label =
          stop.label?.trim() ||
          (role === 'origin'
            ? t('trackOrigin')
            : role === 'destination'
              ? t('trackDestination')
              : t('trackStop', { number: index }))
        const point: PlannerStop = {
          id: `track-${index}-${stop.lat.toFixed(5)}-${stop.lng.toFixed(5)}`,
          label,
          detail: `${stop.lat.toFixed(5)}, ${stop.lng.toFixed(5)}`,
          lat: stop.lat,
          lng: stop.lng,
        }
        return { id: makeId(), role, query: label, point }
      })

      setSlots(nextSlots)
      setPickingStopId(null)
      setCandidates([])
      setSelectedIndex(0)
      setStatus('idle')
      setError(null)
      setOptimized(false)
      pendingAutoCalculateRef.current = true
      setOpen(true)
      return true
    },
    [cancelLocating, setMode, t],
  )

  const closePlanner = useCallback(() => {
    cancelLocating()
    pendingAutoCalculateRef.current = false
    setPickingStopId(null)
    setOpen(false)
  }, [cancelLocating])

  const selectedTrip =
    candidates[selectedIndex]?.trip ?? candidates[0]?.trip ?? null
  const ebikeWarning: EbikeRangeWarning =
    mode === 'ebike' && selectedTrip
      ? ebikeRangeWarning(vehicleProfile, selectedTrip.summary.length)
      : null

  const value: RoutePlannerContextValue = {
    open,
    openPlanner,
    openRouteTo,
    openTrackRoute,
    closePlanner,
    slots,
    points,
    canCalculate,
    locatingOriginId,
    addStop,
    removeStop,
    setStopQuery,
    selectStop,
    locateStop,
    mode,
    setMode,
    avoidTolls,
    setAvoidTolls,
    avoidHighways,
    setAvoidHighways,
    keepOrder,
    setKeepOrder,
    pickingStopId,
    pickOnMap,
    cancelPicking,
    calculate,
    startNavigation,
    clear,
    candidates,
    selectedIndex,
    selectCandidate,
    status,
    error,
    optimized,
    hasRoute: candidates.length > 0,
    vehicleProfile,
    truckConfigured: profileHasTruck(vehicleProfile),
    ebikeWarning,
  }

  return (
    <RoutePlannerContext.Provider value={value}>
      {children}
    </RoutePlannerContext.Provider>
  )
}

export function useRoutePlanner(): RoutePlannerContextValue {
  const context = useContext(RoutePlannerContext)
  if (!context) {
    throw new Error('useRoutePlanner debe usarse dentro de RoutePlannerProvider.')
  }
  return context
}
