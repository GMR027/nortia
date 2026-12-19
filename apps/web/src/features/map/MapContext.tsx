import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { Map as MapLibreMap } from 'maplibre-gl'

export type SelectedPoint = {
  longitude: number
  latitude: number
  /** Nombre visible cuando el punto viene de la barra de búsqueda. */
  label?: string
}

export type MapClickInterceptor = (point: SelectedPoint) => boolean

type MapContextValue = {
  map: MapLibreMap | null
  setMap: (map: MapLibreMap | null) => void
  selectedPoint: SelectedPoint | null
  setSelectedPoint: (point: SelectedPoint | null) => void
  /**
   * Permite que una función externa se quede con el clic del mapa.
   * Se usa, por ejemplo, para marcar puntos de una ruta.
   */
  clickInterceptorRef: { current: MapClickInterceptor | null }
}

const MapContext = createContext<MapContextValue | null>(null)

export function MapProvider({ children }: { children: ReactNode }) {
  const [map, setMapState] = useState<MapLibreMap | null>(null)
  const [selectedPoint, setSelectedPoint] = useState<SelectedPoint | null>(null)
  const clickInterceptorRef = useRef<MapClickInterceptor | null>(null)

  const setMap = useCallback((nextMap: MapLibreMap | null) => {
    setMapState(nextMap)
  }, [])

  const value = useMemo<MapContextValue>(
    () => ({
      map,
      setMap,
      selectedPoint,
      setSelectedPoint,
      clickInterceptorRef,
    }),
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
