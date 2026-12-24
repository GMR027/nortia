import { useCallback, useEffect, useRef, useState } from 'react'
import { useUserPreferences } from '../settings/UserPreferencesContext'
import {
  bearingDegrees,
  distanceMeters,
  type LatLng,
} from '../navigation/geo'
import { nextGpsMode, type GpsMode } from '../navigation/navigation'
import {
  ascentMeters,
  buildElevationProfile,
  isPlausibleStep,
  isUsableFix,
  minimumStepM,
  parseElevationProfile,
  parseWaypoints,
  trackDistanceM,
  type ElevationSample,
} from './trackGeometry'
import type {
  RecordedTrack,
  TrackDraft,
  TrackElevationPoint,
  TrackWaypoint,
} from './types'

export type RecorderStatus = 'idle' | 'recording' | 'paused'

type RecorderError =
  | 'denied'
  | 'unavailable'
  | 'timeout'
  | 'unsupported'
  | 'consent'

const HIGH_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  maximumAge: 0,
  timeout: 12_000,
}

// En rectas se aceptan lecturas algo más espaciadas, pero siempre del GPS: con
// `enableHighAccuracy: false` el trazado saltaba a las antenas de telefonía.
const LOW_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  maximumAge: 3_000,
  timeout: 15_000,
}


function errorCode(error: GeolocationPositionError): RecorderError {
  if (error.code === error.PERMISSION_DENIED) return 'denied'
  if (error.code === error.POSITION_UNAVAILABLE) return 'unavailable'
  return 'timeout'
}

function elapsedSeconds(accumulatedMs: number, activeSince: number | null): number {
  const active = activeSince === null ? 0 : Date.now() - activeSince
  return Math.max(0, Math.floor((accumulatedMs + active) / 1000))
}

export function useTrackRecorder() {
  const { preferences, loading: preferencesLoading } = useUserPreferences()
  const locationConsent = preferences.locationConsent
  const [status, setStatus] = useState<RecorderStatus>('idle')
  const [startedAt, setStartedAt] = useState<string | null>(null)
  const [points, setPoints] = useState<Array<[number, number]>>([])
  const [waypoints, setWaypoints] = useState<TrackWaypoint[]>([])
  const [profile, setProfile] = useState<TrackElevationPoint[]>([])
  const [distanceM, setDistanceM] = useState(0)
  const [elapsedS, setElapsedS] = useState(0)
  const [ascentM, setAscentM] = useState(0)
  const [currentElevation, setCurrentElevation] = useState<number | null>(null)
  const [gpsMode, setGpsMode] = useState<GpsMode>('high')
  const [error, setError] = useState<RecorderError | null>(null)

  const statusRef = useRef<RecorderStatus>('idle')
  const watchRef = useRef<number | null>(null)
  const timerRef = useRef<number | null>(null)
  const startedAtRef = useRef<string | null>(null)
  const activeStartedMsRef = useRef<number | null>(null)
  const accumulatedMsRef = useRef(0)
  const pointsRef = useRef<Array<[number, number]>>([])
  const waypointsRef = useRef<TrackWaypoint[]>([])
  const samplesRef = useRef<ElevationSample[]>([])
  const distanceRef = useRef(0)
  const lastRef = useRef<LatLng | null>(null)
  const lastAtRef = useRef(0)
  const lastHeadingRef = useRef<number | null>(null)
  const straightSamplesRef = useRef(0)
  const gpsModeRef = useRef<GpsMode>('high')
  const skipFirstPointRef = useRef(false)

  const clearWatch = useCallback(() => {
    if (watchRef.current !== null) {
      navigator.geolocation.clearWatch(watchRef.current)
      watchRef.current = null
    }
  }, [])

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const onPositionError = useCallback((problem: GeolocationPositionError) => {
    setError(errorCode(problem))
  }, [])

  const handlePosition = useCallback((position: GeolocationPosition) => {
    if (statusRef.current !== 'recording') return

    const coords = position.coords
    if (!isUsableFix(coords.accuracy, Date.now() - position.timestamp)) return
    const current: LatLng = {
      lat: coords.latitude,
      lng: coords.longitude,
    }
    const previous = lastRef.current
    const step = previous ? distanceMeters(previous, current) : 0

    // Al reanudar, tomamos la nueva posición como referencia sin sumar el
    // desplazamiento que ocurrió durante la pausa.
    if (
      previous === null &&
      skipFirstPointRef.current &&
      pointsRef.current.length > 0
    ) {
      lastRef.current = current
      lastAtRef.current = position.timestamp
      skipFirstPointRef.current = false
      return
    }

    // Ignoramos el temblor del GPS cuando la persona está quieta.
    if (previous && step < minimumStepM(coords.accuracy)) return
    if (
      previous &&
      !isPlausibleStep(step, position.timestamp - lastAtRef.current)
    ) {
      return
    }

    const rawHeading =
      coords.heading !== null && Number.isFinite(coords.heading)
        ? coords.heading
        : null
    const heading =
      rawHeading ??
      (previous && step > 0.5 ? bearingDegrees(previous, current) : null)
    const nextMode = nextGpsMode(
      gpsModeRef.current,
      lastHeadingRef.current,
      heading,
      straightSamplesRef.current,
    )

    straightSamplesRef.current = nextMode.straightSamples
    if (nextMode.mode !== gpsModeRef.current) {
      gpsModeRef.current = nextMode.mode
      setGpsMode(nextMode.mode)
    }
    if (heading !== null) lastHeadingRef.current = heading

    if (previous) distanceRef.current += step
    const altitude =
      coords.altitude !== null &&
      Number.isFinite(coords.altitude) &&
      (coords.altitudeAccuracy === null || coords.altitudeAccuracy <= 50)
        ? coords.altitude
        : null

    lastRef.current = current
    lastAtRef.current = position.timestamp
    pointsRef.current = [
      ...pointsRef.current,
      [current.lng, current.lat],
    ]
    samplesRef.current = [
      ...samplesRef.current,
      {
        lng: current.lng,
        lat: current.lat,
        ele: altitude,
        distanceM: distanceRef.current,
        t: new Date(position.timestamp || Date.now()).toISOString(),
      },
    ]

    const nextProfile = buildElevationProfile(samplesRef.current)
    setPoints(pointsRef.current)
    setDistanceM(distanceRef.current)
    setCurrentElevation(altitude)
    setProfile(nextProfile)
    setAscentM(ascentMeters(nextProfile))
    setError(null)
  }, [])

  useEffect(() => {
    if (status !== 'recording') {
      clearWatch()
      return
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('unsupported')
      return
    }

    watchRef.current = navigator.geolocation.watchPosition(
      handlePosition,
      onPositionError,
      gpsMode === 'high' ? HIGH_OPTIONS : LOW_OPTIONS,
    )

    return () => {
      if (watchRef.current !== null) {
        navigator.geolocation.clearWatch(watchRef.current)
        watchRef.current = null
      }
    }
  }, [clearWatch, gpsMode, handlePosition, onPositionError, status])

  useEffect(() => {
    if (status !== 'recording') {
      clearTimer()
      return
    }

    const tick = () => {
      setElapsedS(
        elapsedSeconds(
          accumulatedMsRef.current,
          activeStartedMsRef.current,
        ),
      )
    }

    tick()
    timerRef.current = window.setInterval(tick, 1_000)
    return () => {
      clearTimer()
    }
  }, [clearTimer, status])

  useEffect(
    () => () => {
      clearWatch()
      clearTimer()
    },
    [clearTimer, clearWatch],
  )

  const start = useCallback(() => {
    if (preferencesLoading || !locationConsent) {
      if (!preferencesLoading) setError('consent')
      return
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('unsupported')
      return
    }

    clearWatch()
    clearTimer()
    const now = Date.now()
    const startedAtIso = new Date(now).toISOString()
    startedAtRef.current = startedAtIso
    setStartedAt(startedAtIso)
    activeStartedMsRef.current = now
    accumulatedMsRef.current = 0
    pointsRef.current = []
    waypointsRef.current = []
    samplesRef.current = []
    distanceRef.current = 0
    lastRef.current = null
    lastHeadingRef.current = null
    straightSamplesRef.current = 0
    gpsModeRef.current = 'high'
    skipFirstPointRef.current = false

    statusRef.current = 'recording'
    setStatus('recording')
    setGpsMode('high')
    setPoints([])
    setWaypoints([])
    setProfile([])
    setDistanceM(0)
    setElapsedS(0)
    setAscentM(0)
    setCurrentElevation(null)
    setError(null)
  }, [
    clearTimer,
    clearWatch,
    locationConsent,
    preferencesLoading,
  ])

  const pause = useCallback(() => {
    if (statusRef.current !== 'recording') return

    if (activeStartedMsRef.current !== null) {
      accumulatedMsRef.current +=
        Date.now() - activeStartedMsRef.current
      activeStartedMsRef.current = null
    }

    statusRef.current = 'paused'
    setStatus('paused')
    setElapsedS(
      elapsedSeconds(accumulatedMsRef.current, null),
    )
  }, [])

  const resume = useCallback(() => {
    if (statusRef.current !== 'paused') return

    lastRef.current = null
    lastHeadingRef.current = null
    straightSamplesRef.current = 0
    gpsModeRef.current = 'high'
    skipFirstPointRef.current = true
    activeStartedMsRef.current = Date.now()

    statusRef.current = 'recording'
    setStatus('recording')
    setGpsMode('high')
    setError(null)
  }, [])

  const stop = useCallback((): RecordedTrack | null => {
    if (statusRef.current === 'idle') return null

    if (
      statusRef.current === 'recording' &&
      activeStartedMsRef.current !== null
    ) {
      accumulatedMsRef.current +=
        Date.now() - activeStartedMsRef.current
      activeStartedMsRef.current = null
    }

    statusRef.current = 'idle'
    setStatus('idle')
    clearWatch()
    clearTimer()

    const trackPoints = [...pointsRef.current]
    const profile: TrackElevationPoint[] = buildElevationProfile(
      samplesRef.current,
    )
    const durationS = Math.max(
      1,
      Math.floor(accumulatedMsRef.current / 1000),
    )
    setElapsedS(durationS)

    if (trackPoints.length < 2 || startedAtRef.current === null) {
      setError('unavailable')
      return null
    }

    const turfDistance = trackDistanceM(trackPoints)
    const endedAt = new Date().toISOString()
    lastRef.current = null

    return {
      startedAt: startedAtRef.current,
      endedAt,
      distanceM:
        turfDistance > 0 ? turfDistance : distanceRef.current,
      ascentM: ascentMeters(profile),
      durationS,
      points: trackPoints,
      elevationProfile: profile,
      waypoints: [...waypointsRef.current],
    }
  }, [clearTimer, clearWatch])

  const markWaypoint = useCallback((label?: string): TrackWaypoint | null => {
    if (statusRef.current === 'idle') return null
    const sample = samplesRef.current[samplesRef.current.length - 1]
    if (!sample) return null

    const waypoint: TrackWaypoint = {
      lat: sample.lat,
      lng: sample.lng,
      recordedAt: new Date().toISOString(),
    }
    const clean = label?.trim().slice(0, 120)
    if (clean) waypoint.label = clean

    const next = [...waypointsRef.current, waypoint]
    waypointsRef.current = next
    setWaypoints(next)
    return waypoint
  }, [])

  const removeWaypoint = useCallback((index: number) => {
    if (index < 0 || index >= waypointsRef.current.length) return
    const next = waypointsRef.current.filter((_, i) => i !== index)
    waypointsRef.current = next
    setWaypoints(next)
  }, [])

  const restoreDraft = useCallback(
    (draft: TrackDraft) => {
      if (statusRef.current !== 'idle') return
      if (!Array.isArray(draft.points) || draft.points.length < 1) return

      clearWatch()
      clearTimer()
      startedAtRef.current = draft.startedAt
      activeStartedMsRef.current = null
      accumulatedMsRef.current = Math.max(0, Math.round(draft.elapsedS * 1000))

      const restoredPoints = draft.points.map(
        ([lng, lat]) => [lng, lat] as [number, number],
      )
      const parsedProfile = parseElevationProfile(draft.elevationProfile)
      let cumulative = 0
      const samples: ElevationSample[] =
        parsedProfile.length >= 2
          ? parsedProfile.map((point) => ({
              lng: point.lng,
              lat: point.lat,
              ele: point.ele,
              distanceM: point.d,
              t: point.t ?? null,
            }))
          : restoredPoints.map(([lng, lat], index) => {
              if (index > 0) {
                const [prevLng, prevLat] = restoredPoints[index - 1]
                cumulative += distanceMeters(
                  { lat: prevLat, lng: prevLng },
                  { lat, lng },
                )
              }
              return { lng, lat, ele: null, distanceM: cumulative }
            })

      pointsRef.current = restoredPoints
      waypointsRef.current = parseWaypoints(draft.waypoints)
      samplesRef.current = samples
      distanceRef.current = Number.isFinite(draft.distanceM)
        ? draft.distanceM
        : cumulative
      lastRef.current = null
      lastHeadingRef.current = null
      straightSamplesRef.current = 0
      gpsModeRef.current = 'high'
      skipFirstPointRef.current = true

      statusRef.current = 'paused'
      setStatus('paused')
      setStartedAt(draft.startedAt)
      setPoints(restoredPoints)
      setWaypoints(waypointsRef.current)
      setDistanceM(distanceRef.current)
      setElapsedS(Math.max(0, Math.floor(accumulatedMsRef.current / 1000)))
      const restoredProfile = buildElevationProfile(samples)
      setProfile(restoredProfile)
      setAscentM(ascentMeters(restoredProfile))
      setCurrentElevation(samples[samples.length - 1]?.ele ?? null)
      setGpsMode('high')
      setError(null)
    },
    [clearTimer, clearWatch],
  )

  const cancel = useCallback(() => {
    clearWatch()
    clearTimer()
    statusRef.current = 'idle'
    activeStartedMsRef.current = null
    accumulatedMsRef.current = 0
    pointsRef.current = []
    waypointsRef.current = []
    samplesRef.current = []
    distanceRef.current = 0
    lastRef.current = null
    lastHeadingRef.current = null
    straightSamplesRef.current = 0
    gpsModeRef.current = 'high'
    skipFirstPointRef.current = false
    startedAtRef.current = null
    setStartedAt(null)
    setStatus('idle')
    setPoints([])
    setWaypoints([])
    setProfile([])
    setDistanceM(0)
    setElapsedS(0)
    setAscentM(0)
    setCurrentElevation(null)
    setGpsMode('high')
    setError(null)
  }, [clearTimer, clearWatch])

  return {
    status,
    recording: status === 'recording',
    paused: status === 'paused',
    startedAt,
    points,
    waypoints,
    profile,
    distanceM,
    elapsedS,
    ascentM,
    currentElevation,
    gpsMode,
    error,
    start,
    pause,
    resume,
    stop,
    cancel,
    markWaypoint,
    removeWaypoint,
    restoreDraft,
  }
}
