import { useCallback, useEffect, useRef, useState } from 'react'
import { useUserPreferences } from '../settings/UserPreferencesContext'
import { bearingDegrees, distanceMeters, type LatLng } from './geo'
import { nextGpsMode, type GpsMode } from './navigation'

export type NavigationPosition = LatLng & {
  accuracy: number
  speed: number | null
  heading: number | null
}

export type LocationErrorCode =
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

const LOW_INTERVAL_MS = 3_000
const MIN_MOVING_SPEED = 1.5

function errorCode(error: GeolocationPositionError): LocationErrorCode {
  if (error.code === error.PERMISSION_DENIED) return 'denied'
  if (error.code === error.POSITION_UNAVAILABLE) return 'unavailable'
  return 'timeout'
}

/**
 * Sigue la ubicación con GPS de alta precisión.
 * Si el rumbo cambia menos de 10° durante 3 muestras, baja a una lectura
 * cada 3 segundos. Al detectar una curva vuelve a 1 Hz.
 */
export function useNavigationLocation() {
  const { preferences, loading: preferencesLoading } = useUserPreferences()
  const locationConsent = preferences.locationConsent
  const [position, setPosition] = useState<NavigationPosition | null>(null)
  const [heading, setHeading] = useState<number | null>(null)
  const [gpsMode, setGpsMode] = useState<GpsMode>('high')
  const [error, setError] = useState<LocationErrorCode | null>(null)
  const [retryKey, setRetryKey] = useState(0)

  const modeRef = useRef<GpsMode>('high')
  const lastPositionRef = useRef<NavigationPosition | null>(null)
  const lastTimestampRef = useRef<number | null>(null)
  const lastHeadingRef = useRef<number | null>(null)
  const straightSamplesRef = useRef(0)

  useEffect(() => {
    if (preferencesLoading) return

    if (!locationConsent) {
      setPosition(null)
      setHeading(null)
      setError('consent')
      return
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('unsupported')
      return
    }

    let cancelled = false
    let watchId: number | null = null
    let pollId: number | null = null

    const onPosition = (result: GeolocationPosition) => {
      if (cancelled) return

      const coords = result.coords
      const current: NavigationPosition = {
        lat: coords.latitude,
        lng: coords.longitude,
        accuracy: coords.accuracy,
        speed: Number.isFinite(coords.speed) ? coords.speed : null,
        heading:
          coords.heading !== null && Number.isFinite(coords.heading)
            ? coords.heading
            : null,
      }

      const previous = lastPositionRef.current
      const previousTimestamp = lastTimestampRef.current
      let nextHeading = current.heading

      if (nextHeading === null && previous && previousTimestamp !== null) {
        const elapsed = Math.max(0, result.timestamp - previousTimestamp) / 1000
        const moved = distanceMeters(previous, current)

        if (moved > 2) {
          nextHeading = bearingDegrees(previous, current)
        } else if (elapsed > 0 && moved > 0.5) {
          nextHeading = bearingDegrees(previous, current)
        }
      }

      if (nextHeading === null) nextHeading = lastHeadingRef.current

      const computedSpeed =
        previous && previousTimestamp !== null
          ? (distanceMeters(previous, current) /
              Math.max(1, result.timestamp - previousTimestamp)) *
            1000
          : null
      const speed =
        current.speed !== null && current.speed > 0
          ? current.speed
          : computedSpeed

      if (
        speed !== null &&
        speed > MIN_MOVING_SPEED &&
        lastHeadingRef.current !== null &&
        nextHeading !== null
      ) {
        const next = nextGpsMode(
          modeRef.current,
          lastHeadingRef.current,
          nextHeading,
          straightSamplesRef.current,
        )

        straightSamplesRef.current = next.straightSamples

        if (next.mode !== modeRef.current) {
          modeRef.current = next.mode
          setGpsMode(next.mode)
        }
      } else {
        straightSamplesRef.current = 0
      }

      lastPositionRef.current = current
      lastTimestampRef.current = result.timestamp
      lastHeadingRef.current = nextHeading

      setPosition(current)
      setHeading(nextHeading)
      setError(null)
    }

    const onError = (problem: GeolocationPositionError) => {
      if (!cancelled) setError(errorCode(problem))
    }

    if (modeRef.current === 'high') {
      watchId = navigator.geolocation.watchPosition(
        onPosition,
        onError,
        HIGH_OPTIONS,
      )
    } else {
      const poll = () => {
        if (!cancelled) {
          navigator.geolocation.getCurrentPosition(onPosition, onError, HIGH_OPTIONS)
        }
      }

      poll()
      pollId = window.setInterval(poll, LOW_INTERVAL_MS)
    }

    return () => {
      cancelled = true
      if (watchId !== null) navigator.geolocation.clearWatch(watchId)
      if (pollId !== null) window.clearInterval(pollId)
    }
  }, [gpsMode, locationConsent, preferencesLoading, retryKey])

  const retry = useCallback(() => {
    setError(null)
    modeRef.current = 'high'
    setGpsMode('high')
    setRetryKey((current) => current + 1)
  }, [])

  return { position, heading, gpsMode, error, retry }
}
