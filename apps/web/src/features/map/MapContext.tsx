import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { Map as MapLibreMap } from 'maplibre-gl'

export type SelectedPoint = {
  longitude: number
  latitude: number
}

type MapContextValue = {
  map: MapLibreMap | null
  setMap: (map: MapLibreMap | null) => void
  selectedPoint: SelectedPoint | null
  setSelectedPoint: (point: SelectedPoint | null) => void
}

const MapContext = createContext<MapContextValue | null>(null)

export function MapProvider({ children }: { children: ReactNode }) {
  const [map, setMapState] = useState<MapLibreMap | null>(null)
  const [selectedPoint, setSelectedPoint] = useState<SelectedPoint | null>(null)

  const setMap = useCallback((nextMap: MapLibreMap | null) => {
    setMapState(nextMap)
  }, [])

  const value = useMemo<MapContextValue>(
    () => ({ map, setMap, selectedPoint, setSelectedPoint }),
    [map, setMap, selectedPoint],
  )

  return <MapContext.Provider value={value}>{children}</MapContext.Provider>
}

export function useMap(): MapContextValue {
  const context = useContext(MapContext)
  if (!context) {
    throw new Error('useMap debe usarse dentro de MapProvider.')
  }
  return context
}
