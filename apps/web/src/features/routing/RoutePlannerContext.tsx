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
import {
  optimizedRoute,
  route,
  totalAscent,
  ValhallaError,
  type ActiveTravelMode,
  type RoutePoint,
} from '@nortia/shared'
import { useLocale } from '@nortia/shared/i18n'
import { useMap } from '../map/MapContext'
import {
  ELEVATION_INTERVAL_METERS,
  MAX_ROUTE_POINTS,
  VALHALLA_BASE_URL,
} from './constants'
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
  closePlanner: () => void
  slots: StopSlot[]
  points: PlannerStop[]
  canCalculate: boolean
  addStop: () => void
  removeStop: (id: string) => void
  setStopQuery: (id: string, query: string) => void
  selectStop: (id: string, point: PlannerStop) => void
  mode: ActiveTravelMode
  setMode: (mode: ActiveTravelMode) => void
  avoidTolls: boolean
  setAvoidTolls: (value: boolean) => void
  avoidHighways: boolean
  setAvoidHighways: (value: boolean) => void
  keepOrder: boolean
  setKeepOrder: (value: boolean) => void
  calculate: () => void
  clear: () => void
  candidates: RouteCandidate[]
  selectedIndex: number
  selectCandidate: (index: number) => void
  status: PlannerStatus
  error: PlannerError | null
  optimized: boolean
  hasRoute: boolean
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
  const { map } = useMap()
  const { locale } = useLocale()
  const [open, setOpen] = useState(false)
  const [slots, setSlots] = useState<StopSlot[]>(createInitialSlots)
  const [mode, setMode] = useState<ActiveTravelMode>('walk')
  const [avoidTolls, setAvoidTolls] = useState(false)
  const [avoidHighways, setAvoidHighways] = useState(false)
  const [keepOrder, setKeepOrder] = useState(false)
  const [candidates, setCandidates] = useState<RouteCandidate[]>([])
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [status, setStatus] = useState<PlannerStatus>('idle')
  const [error, setError] = useState<PlannerError | null>(null)
  const [optimized, setOptimized] = useState(false)

  const requestIdRef = useRef(0)
  const controllerRef = useRef<AbortController | null>(null)
  const hasRouteRef = useRef(false)

  const points = useMemo(
    () =>
      slots
        .map((slot) => slot.point)
        .filter((point): point is PlannerStop => point !== null),
    [slots],
  )

  const canCalculate = slots.length >= 2 && points.length === slots.length

  const runCalculation = useCallback(async () => {
    if (!canCalculate) return

    const routePoints: RoutePoint[] = slots
      .map((slot) => slot.point)
      .filter((point): point is PlannerStop => point !== null)
      .map((point) => ({
        lat: point.lat,
        lng: point.lng,
        name: point.label,
      }))

    if (routePoints.length !== slots.length) return

    const isOptimized = routePoints.length >= 3 && !keepOrder
    const controller = new AbortController()
    controllerRef.current?.abort()
    controllerRef.current = controller
    const requestId = requestIdRef.current + 1
    requestIdRef.current = requestId

    setStatus('loading')
    setError(null)

    const autoOptions: Record<string, number> = {}
    if (avoidTolls) autoOptions.use_tolls = 0
    if (avoidHighways) autoOptions.use_highways = 0

    const costingOptions =
      mode === 'car' && Object.keys(autoOptions).length > 0
        ? { auto: autoOptions }
        : undefined

    const options = {
      baseUrl: VALHALLA_BASE_URL,
      language: locale,
      units: 'kilometers' as const,
      signal: controller.signal,
      ...(mode === 'car'
        ? {}
        : { elevationInterval: ELEVATION_INTERVAL_METERS }),
      ...(routePoints.length === 2 && mode === 'car'
        ? { alternates: 2 }
        : {}),
      ...(costingOptions ? { costingOptions } : {}),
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
  ])

  const calculate = useCallback(() => {
    void runCalculation()
  }, [runCalculation])

  const calculateRef = useRef(calculate)
  calculateRef.current = calculate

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
    slots,
  ])

  useEffect(
    () => () => {
      controllerRef.current?.abort()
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

  const removeStop = useCallback((id: string) => {
    setSlots((current) =>
      current.filter((slot) => slot.id !== id || slot.role !== 'stop'),
    )
  }, [])

  const setStopQuery = useCallback((id: string, query: string) => {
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
  }, [])

  const selectStop = useCallback(
    (id: string, point: PlannerStop) => {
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
    [map],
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
    setSlots(createInitialSlots())
    setCandidates([])
    setSelectedIndex(0)
    setStatus('idle')
    setError(null)
    setOptimized(false)
    hasRouteRef.current = false
  }, [])

  const openPlanner = useCallback(() => setOpen(true), [])
  const closePlanner = useCallback(() => setOpen(false), [])

  const value: RoutePlannerContextValue = {
    open,
    openPlanner,
    closePlanner,
    slots,
    points,
    canCalculate,
    addStop,
    removeStop,
    setStopQuery,
    selectStop,
    mode,
    setMode,
    avoidTolls,
    setAvoidTolls,
    avoidHighways,
    setAvoidHighways,
    keepOrder,
    setKeepOrder,
    calculate,
    clear,
    candidates,
    selectedIndex,
    selectCandidate,
    status,
    error,
    optimized,
    hasRoute: candidates.length > 0,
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
