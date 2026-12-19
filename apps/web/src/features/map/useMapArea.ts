import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocale } from '@nortia/shared/i18n'
import { distanceMeters } from '../navigation/geo'
import { useOnlineStatus } from '../offline/useOnlineStatus'
import { reversePlace, type GeocodeArea } from '../routing/nominatim'
import { useUserPreferences } from '../settings/UserPreferencesContext'
import { useMap } from './MapContext'
import { formatMapArea } from './mapArea'

const MOVE_DEBOUNCE_MS = 450
const MIN_REVERSE_DISTANCE_M = 250
const GEOLOCATION_TIMEOUT_MS = 12_000
const MANUAL_GEOLOCATION_TIMEOUT_MS = 15_000

type RequestedCenter = {
  lat: number
  lng: number
  language: 'es' | 'en'
}

export type MapLocationError =
  | 'consent'
  | 'denied'
  | 'unavailable'
  | 'timeout'
  | 'unsupported'

export type MapUserPosition = {
  lat: number
  lng: number
  accuracy: number
}

export type MapAreaState = {
  label: string
  userPosition: MapUserPosition | null
  locating: boolean
  locationError: MapLocationError | null
  locateUser: () => void
  updateForPlace: (lat: number, lng: number, area?: GeocodeArea) => void
}

/**
 * Mantiene la ciudad y el estado que se muestran en el panel principal.
 * Centra el mapa en la ubicación del usuario al entrar y luego actualiza el
 * texto con el área del centro cada vez que el mapa se mueve.
 */
export function useMapArea(): MapAreaState {
  const { map } = useMap()
  const { locale } = useLocale()
  const online = useOnlineStatus()
  const { preferences, loading: preferencesLoading } = useUserPreferences()
  const [area, setArea] = useState<GeocodeArea | null>(null)
  const [locationGranted, setLocationGranted] = useState(false)
  const [userPosition, setUserPosition] = useState<MapUserPosition | null>(
    null,
  )
  const [locating, setLocating] = useState(false)
  const [locationError, setLocationError] =
    useState<MapLocationError | null>(null)

  const languageRef = useRef<'es' | 'en'>(locale)
  languageRef.current = locale
  const onlineRef = useRef(online)
  onlineRef.current = online
  const locationGrantedRef = useRef(false)

  const lastRequestRef = useRef<RequestedCenter | null>(null)
  const requestIdRef = useRef(0)
  const controllerRef = useRef<AbortController | null>(null)
  const timerRef = useRef<number | null>(null)
  const geolocationAskedRef = useRef(false)
  const geoRequestIdRef = useRef(0)

  const resolveArea = useCallback(
    (lat: number, lng: number, options?: { force?: boolean }) => {
      if (!onlineRef.current) return
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return

      const language = languageRef.current
      const last = lastRequestRef.current
      if (
        !options?.force &&
        last &&
        last.language === language &&
        distanceMeters({ lat, lng }, { lat: last.lat, lng: last.lng }) <
          MIN_REVERSE_DISTANCE_M
      ) {
        return
      }

      lastRequestRef.current = { lat, lng, language }
      requestIdRef.current += 1
      const requestId = requestIdRef.current
      controllerRef.current?.abort()
      const controller = new AbortController()
      controllerRef.current = controller

      void reversePlace(lat, lng, { language, signal: controller.signal })
        .then((result) => {
          if (requestId !== requestIdRef.current) return
          if (result?.area) setArea(result.area)
        })
        .catch(() => {
          // Sin red o con el límite de Nominatim conservamos el área visible.
        })
    },
    [],
  )

  // Al mover el mapa actualizamos el área del centro con un pequeño retardo
  // para no consultar en cada fotograma del arrastre.
  useEffect(() => {
    if (!map) return

    const onMoveEnd = () => {
      if (!locationGrantedRef.current) return

      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null
        const center = map.getCenter()
        resolveArea(center.lat, center.lng)
      }, MOVE_DEBOUNCE_MS)
    }

    map.on('moveend', onMoveEnd)

    return () => {
      map.off('moveend', onMoveEnd)
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }
  }, [map, resolveArea])

  // Resuelve el área del centro cuando ya hubo permiso de ubicación, al cambiar
  // de idioma y al recuperar la conexión. Sin permiso el panel muestra Nortia.
  useEffect(() => {
    if (!map || !online || !locationGranted) return
    const center = map.getCenter()
    resolveArea(center.lat, center.lng, { force: true })
  }, [locale, locationGranted, map, online, resolveArea])

  const applyUserPosition = useCallback(
    (
      position: GeolocationPosition,
      options: { center: boolean; zoom: boolean },
    ) => {
      const { latitude, longitude, accuracy } = position.coords
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return

      setUserPosition({
        lat: latitude,
        lng: longitude,
        accuracy: Number.isFinite(accuracy) ? accuracy : 0,
      })

      if (options.center && map) {
        try {
          if (options.zoom) {
            map.easeTo({
              center: [longitude, latitude],
              zoom: Math.max(map.getZoom(), 15),
              duration: 700,
            })
          } else {
            map.jumpTo({ center: [longitude, latitude] })
          }
        } catch {
          // El mapa pudo desmontarse mientras llegaba la ubicación.
        }
      }

      locationGrantedRef.current = true
      setLocationGranted(true)
    },
    [map],
  )

  // Centra el mapa en la ubicación real del usuario si dio su permiso.
  useEffect(() => {
    if (!map || preferencesLoading || geolocationAskedRef.current) return
    if (!preferences.locationConsent) return

    geolocationAskedRef.current = true

    if (typeof navigator === 'undefined' || !navigator.geolocation) return

    geoRequestIdRef.current += 1
    const requestId = geoRequestIdRef.current

    try {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          if (requestId !== geoRequestIdRef.current) return
          applyUserPosition(position, { center: true, zoom: false })
        },
        () => {
          // Sin permiso o sin señal el panel conserva el texto Nortia.
        },
        {
          enableHighAccuracy: true,
          maximumAge: 0,
          timeout: GEOLOCATION_TIMEOUT_MS,
        },
      )
    } catch {
      // Algunos navegadores bloquean la API fuera de un gesto del usuario.
    }
  }, [applyUserPosition, map, preferences.locationConsent, preferencesLoading])

  const locateUser = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationError('unsupported')
      return
    }
    if (!preferences.locationConsent) {
      setLocationError('consent')
      return
    }

    // Esta lectura manual invalida cualquier solicitud automática pendiente:
    // una respuesta vieja no debe mover el mapa después de una más reciente.
    geolocationAskedRef.current = true
    geoRequestIdRef.current += 1
    const requestId = geoRequestIdRef.current
    setLocating(true)
    setLocationError(null)

    try {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          if (requestId !== geoRequestIdRef.current) return
          setLocating(false)
          setLocationError(null)
          applyUserPosition(position, { center: true, zoom: true })
        },
        (problem) => {
          if (requestId !== geoRequestIdRef.current) return
          setLocating(false)
          if (problem.code === problem.PERMISSION_DENIED) {
            setLocationError('denied')
          } else if (problem.code === problem.POSITION_UNAVAILABLE) {
            setLocationError('unavailable')
          } else {
            setLocationError('timeout')
          }
        },
        {
          enableHighAccuracy: true,
          maximumAge: 0,
          timeout: MANUAL_GEOLOCATION_TIMEOUT_MS,
        },
      )
    } catch {
      if (requestId !== geoRequestIdRef.current) return
      setLocating(false)
      setLocationError('unavailable')
    }
  }, [applyUserPosition, preferences.locationConsent])

  useEffect(() => {
    return () => {
      geoRequestIdRef.current += 1
      controllerRef.current?.abort()
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }
  }, [])

  const updateForPlace = useCallback(
    (lat: number, lng: number, nextArea?: GeocodeArea) => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }

      if (nextArea) {
        requestIdRef.current += 1
        controllerRef.current?.abort()
        lastRequestRef.current = {
          lat,
          lng,
          language: languageRef.current,
        }
        setArea(nextArea)
        return
      }

      resolveArea(lat, lng, { force: true })
    },
    [resolveArea],
  )

  return {
    label: formatMapArea(area),
    userPosition,
    locating,
    locationError,
    locateUser,
    updateForPlace,
  }
}
