import { distanceMeters, type LatLng } from '../navigation/geo'

export const PARKING_STORAGE_KEY = 'nortia.parking.point'
/** Radio para considerar que un destino o una llegada coincide con el auto. */
export const PARKING_MATCH_RADIUS_M = 75

export type ParkingPoint = {
  latitude: number
  longitude: number
  createdAt: number
  accuracy?: number
  label?: string
}

export type NewParkingPoint = {
  latitude: number
  longitude: number
  accuracy?: number
  label?: string
}

function isValidLatitude(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= -90 && value <= 90
}

function isValidLongitude(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= -180 &&
    value <= 180
  )
}

export function isValidParkingPoint(value: unknown): value is ParkingPoint {
  if (!value || typeof value !== 'object') return false

  const point = value as Partial<ParkingPoint>

  return (
    isValidLatitude(point.latitude) &&
    isValidLongitude(point.longitude) &&
    typeof point.createdAt === 'number' &&
    Number.isFinite(point.createdAt) &&
    point.createdAt > 0 &&
    (point.accuracy === undefined ||
      (typeof point.accuracy === 'number' &&
        Number.isFinite(point.accuracy) &&
        point.accuracy >= 0)) &&
    (point.label === undefined || typeof point.label === 'string')
  )
}

/** Crea un punto de estacionamiento válido con la hora actual del dispositivo. */
export function createParkingPoint(
  input: NewParkingPoint,
  now = Date.now(),
): ParkingPoint | null {
  const label = input.label?.trim()

  const point: ParkingPoint = {
    latitude: input.latitude,
    longitude: input.longitude,
    createdAt: now,
    ...(typeof input.accuracy === 'number' &&
    Number.isFinite(input.accuracy) &&
    input.accuracy >= 0
      ? { accuracy: input.accuracy }
      : {}),
    ...(label ? { label } : {}),
  }

  return isValidParkingPoint(point) ? point : null
}

export function loadParkingPoint(): ParkingPoint | null {
  if (typeof window === 'undefined') return null

  try {
    const raw = window.localStorage.getItem(PARKING_STORAGE_KEY)
    if (!raw) return null

    const parsed: unknown = JSON.parse(raw)
    if (!isValidParkingPoint(parsed)) {
      clearParkingPoint()
      return null
    }

    return parsed
  } catch {
    clearParkingPoint()
    return null
  }
}

export function saveParkingPoint(point: ParkingPoint): void {
  if (!isValidParkingPoint(point)) return
  if (typeof window === 'undefined') return

  try {
    window.localStorage.setItem(PARKING_STORAGE_KEY, JSON.stringify(point))
  } catch {
    // Si el navegador bloquea el almacenamiento, el punto dura lo que la app.
  }
}

export function clearParkingPoint(): void {
  if (typeof window === 'undefined') return

  try {
    window.localStorage.removeItem(PARKING_STORAGE_KEY)
  } catch {
    // Nada que limpiar.
  }
}

export function isNearParking(
  parking: Pick<ParkingPoint, 'latitude' | 'longitude'>,
  point: LatLng,
  radius = PARKING_MATCH_RADIUS_M,
): boolean {
  return (
    distanceMeters(
      { lat: parking.latitude, lng: parking.longitude },
      point,
    ) <= radius
  )
}
