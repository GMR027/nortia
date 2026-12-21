import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  PARKING_STORAGE_KEY,
  clearParkingPoint,
  createParkingPoint,
  isValidParkingPoint,
  loadParkingPoint,
  saveParkingPoint,
  type NewParkingPoint,
  type ParkingPoint,
} from './parking'

type ParkingContextValue = {
  parking: ParkingPoint | null
  markParking: (input: NewParkingPoint) => ParkingPoint | null
  restoreParking: (point: ParkingPoint | null) => void
  clearParking: () => void
}

const ParkingContext = createContext<ParkingContextValue | null>(null)

export function ParkingProvider({ children }: { children: ReactNode }) {
  const [parking, setParking] = useState<ParkingPoint | null>(() =>
    loadParkingPoint(),
  )

  const markParking = useCallback((input: NewParkingPoint) => {
    const next = createParkingPoint(input)
    if (!next) return null

    saveParkingPoint(next)
    setParking(next)
    return next
  }, [])

  const restoreParking = useCallback((point: ParkingPoint | null) => {
    if (!point || !isValidParkingPoint(point)) {
      clearParkingPoint()
      setParking(null)
      return
    }

    saveParkingPoint(point)
    setParking(point)
  }, [])

  const clearParking = useCallback(() => {
    clearParkingPoint()
    setParking(null)
  }, [])

  // Otra pestaña puede marcar o quitar el estacionamiento; mantenemos sincronía.
  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      typeof window.addEventListener !== 'function'
    ) {
      return
    }

    const onStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== PARKING_STORAGE_KEY) return
      setParking(loadParkingPoint())
    }

    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const value = useMemo<ParkingContextValue>(
    () => ({ parking, markParking, restoreParking, clearParking }),
    [clearParking, markParking, parking, restoreParking],
  )

  return (
    <ParkingContext.Provider value={value}>{children}</ParkingContext.Provider>
  )
}

export function useParking(): ParkingContextValue {
  const context = useContext(ParkingContext)
  if (!context) {
    throw new Error('useParking debe usarse dentro de ParkingProvider.')
  }
  return context
}
