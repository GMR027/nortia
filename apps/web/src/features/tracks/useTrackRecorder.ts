import { useCallback, useEffect, useRef, useState } from 'react'
import { useUserPreferences } from '../settings/UserPreferencesContext'
import { distanceMeters, type LatLng } from '../navigation/geo'
import type { RecordedTrack } from './types'

type RecorderError =
  | 'denied'
  | 'unavailable'
  | 'timeout'
  | 'unsupported'
  | 'consent'

function errorCode(error: GeolocationPositionError): RecorderError {
  if (error.code === error.PERMISSION_DENIED) return 'denied'
  if (error.code === error.POSITION_UNAVAILABLE) return 'unavailable'
  return 'timeout'
}

export function useTrackRecorder() {
  const { preferences, loading: preferencesLoading } = useUserPreferences()
  const locationConsent = preferences.locationConsent
  const [recording, setRecording] = useState(false)
  const [points, setPoints] = useState<Array<[number, number]>>([])
  const [distanceM, setDistanceM] = useState(0)
  const [elapsedS, setElapsedS] = useState(0)
  const [error, setError] = useState<RecorderError | null>(null)

  const watchRef = useRef<number | null>(null)
  const timerRef = useRef<number | null>(null)
  const startedAtRef = useRef<string | null>(null)
  const startedMsRef = useRef<number | null>(null)
  const pointsRef = useRef<Array<[number, number]>>([])
  const lastRef = useRef<LatLng | null>(null)
  const distanceRef = useRef(0)

  const clear = useCallback(() => {
    if (watchRef.current !== null) {
      navigator.geolocation.clearWatch(watchRef.current)
      watchRef.current = null
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
  }, [])

  useEffect(() => clear, [clear])

  const start = useCallback(() => {
    if (preferencesLoading || !locationConsent) {
      if (!preferencesLoading) setError('consent')
      return
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('unsupported')
      return
    }

    clear()
    const now = new Date()
    startedAtRef.current = now.toISOString()
    startedMsRef.current = now.getTime()
    pointsRef.current = []
    lastRef.current = null
    distanceRef.current = 0
    setPoints([])
    setDistanceM(0)
    setElapsedS(0)
    setError(null)
    setRecording(true)

    watchRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const current: LatLng = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        }
        const previous = lastRef.current

        if (previous) {
          const step = distanceMeters(previous, current)
          if (step < 2) return
          distanceRef.current += step
          setDistanceM(distanceRef.current)
        }

        lastRef.current = current
        pointsRef.current = [
          ...pointsRef.current,
          [current.lng, current.lat],
        ]
        setPoints(pointsRef.current)
        setError(null)
      },
      (problem) => setError(errorCode(problem)),
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 12_000,
      },
    )

    timerRef.current = window.setInterval(() => {
      if (startedMsRef.current === null) return
      setElapsedS(
        Math.max(0, Math.round((Date.now() - startedMsRef.current) / 1000)),
      )
    }, 1_000)
  }, [clear, locationConsent, preferencesLoading])

  const stop = useCallback((): RecordedTrack | null => {
    clear()
    setRecording(false)

    if (pointsRef.current.length < 2 || startedAtRef.current === null) {
      setError('unavailable')
      return null
    }

    const endedAt = new Date()
    const startedMs = startedMsRef.current ?? endedAt.getTime()
    const durationS = Math.max(1, Math.round((endedAt.getTime() - startedMs) / 1000))

    return {
      startedAt: startedAtRef.current,
      endedAt: endedAt.toISOString(),
      distanceM: distanceRef.current,
      durationS,
      points: pointsRef.current,
    }
  }, [clear])

  const cancel = useCallback(() => {
    clear()
    setRecording(false)
    setPoints([])
    setDistanceM(0)
    setElapsedS(0)
    pointsRef.current = []
    lastRef.current = null
    distanceRef.current = 0
  }, [clear])

  return {
    recording,
    points,
    distanceM,
    elapsedS,
    error,
    start,
    stop,
    cancel,
  }
}
