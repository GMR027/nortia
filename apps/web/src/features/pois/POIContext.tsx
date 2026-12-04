import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useQuery } from '@tanstack/react-query'
import { useMap } from '../map/MapContext'
import { useMapPreferences } from '../map/MapPreferencesContext'
import { usePerformanceProfile } from '../performance/usePerformanceProfile'
import type { PerformanceProfile } from '../performance/profile'
import {
  DEFAULT_ACTIVE_LAYERS,
  FALLBACK_POI_CATEGORIES,
  usePOICategories,
} from './categories'
import { fetchPOIs } from './overpass'
import type { BBox, POI, POICategory } from './types'

type POIContextValue = {
  categories: POICategory[]
  categoriesLoading: boolean
  activeLayers: string[]
  toggleLayer: (slug: string) => void
  clearFilters: () => void
  resetFilters: () => void
  pois: POI[]
  count: number
  loading: boolean
  error: boolean
  retry: () => void
  zoomTooFar: boolean
  profile: PerformanceProfile
  selectedPOI: POI | null
  setSelectedPOI: (poi: POI | null) => void
  filtersOpen: boolean
  openFilters: () => void
  closeFilters: () => void
}

const POIContext = createContext<POIContextValue | null>(null)
const EMPTY_POIS: POI[] = []

function roundCoordinate(value: number): number {
  return Number(value.toFixed(5))
}

export function POIProvider({ children }: { children: ReactNode }) {
  const { map } = useMap()
  const { activeLayers, updatePreferences } = useMapPreferences()
  const profile = usePerformanceProfile()
  const categoriesQuery = usePOICategories()

  const categories = categoriesQuery.data ?? FALLBACK_POI_CATEGORIES
  const activeCategorySlugs = useMemo(
    () => activeLayers.filter((slug) => categories.some((item) => item.slug === slug)),
    [activeLayers, categories],
  )
  const activeCategories = useMemo(
    () => categories.filter((category) => activeCategorySlugs.includes(category.slug)),
    [categories, activeCategorySlugs],
  )

  const [bbox, setBbox] = useState<BBox | null>(null)
  const [zoom, setZoom] = useState(0)
  const [selectedPOI, setSelectedPOI] = useState<POI | null>(null)
  const [filtersOpen, setFiltersOpen] = useState(false)

  useEffect(() => {
    if (!map) {
      setBbox(null)
      setZoom(0)
      return
    }

    let timer: number | null = null

    const update = () => {
      const bounds = map.getBounds()
      setBbox([
        roundCoordinate(bounds.getWest()),
        roundCoordinate(bounds.getSouth()),
        roundCoordinate(bounds.getEast()),
        roundCoordinate(bounds.getNorth()),
      ])
      setZoom(map.getZoom())
    }

    const schedule = () => {
      if (timer !== null) window.clearTimeout(timer)
      timer = window.setTimeout(update, 500)
    }

    update()
    map.on('moveend', schedule)
    map.once('load', update)

    return () => {
      map.off('moveend', schedule)
      map.off('load', update)
      if (timer !== null) window.clearTimeout(timer)
    }
  }, [map])

  const limit = profile === 'high' ? 150 : 50
  const queryEnabled =
    Boolean(map) &&
    Boolean(bbox) &&
    zoom >= 10 &&
    activeCategories.length > 0 &&
    limit > 0

  const bboxKey = bbox ? bbox.join(',') : ''
  const slugKey = [...activeCategorySlugs].sort().join(',')

  const poisQuery = useQuery({
    queryKey: ['pois', bboxKey, slugKey, limit],
    queryFn: ({ signal }) =>
      fetchPOIs(bbox as BBox, activeCategories, signal, limit),
    enabled: queryEnabled,
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
    retry: 2,
    retryDelay: (attempt) => Math.min(1_000 * 2 ** attempt, 8_000),
    refetchOnWindowFocus: false,
  })

  const pois = useMemo(
    () => (queryEnabled ? (poisQuery.data?.pois ?? EMPTY_POIS) : EMPTY_POIS),
    [queryEnabled, poisQuery.data],
  )

  const retry = useCallback(() => {
    void poisQuery.refetch()
  }, [poisQuery.refetch])

  useEffect(() => {
    if (!selectedPOI) return
    if (!activeLayers.includes(selectedPOI.category)) setSelectedPOI(null)
  }, [activeLayers, selectedPOI])

  const toggleLayer = useCallback(
    (slug: string) => {
      const next = activeLayers.includes(slug)
        ? activeLayers.filter((item) => item !== slug)
        : [...activeLayers, slug]
      void updatePreferences({ activeLayers: next })
    },
    [activeLayers, updatePreferences],
  )

  const clearFilters = useCallback(() => {
    void updatePreferences({ activeLayers: [] })
    setSelectedPOI(null)
  }, [updatePreferences])

  const resetFilters = useCallback(() => {
    void updatePreferences({ activeLayers: [...DEFAULT_ACTIVE_LAYERS] })
    setSelectedPOI(null)
  }, [updatePreferences])

  const openFilters = useCallback(() => {
    setSelectedPOI(null)
    setFiltersOpen(true)
  }, [])

  const closeFilters = useCallback(() => setFiltersOpen(false), [])

  const value = useMemo<POIContextValue>(
    () => ({
      categories,
      categoriesLoading: categoriesQuery.isLoading,
      activeLayers,
      toggleLayer,
      clearFilters,
      resetFilters,
      pois,
      count: pois.length,
      loading: queryEnabled && poisQuery.isFetching,
      error: queryEnabled && poisQuery.isError,
      retry,
      zoomTooFar: Boolean(map) && zoom > 0 && zoom < 10,
      profile,
      selectedPOI,
      setSelectedPOI,
      filtersOpen,
      openFilters,
      closeFilters,
    }),
    [
      categories,
      categoriesQuery.isLoading,
      activeLayers,
      toggleLayer,
      clearFilters,
      resetFilters,
      queryEnabled,
      pois,
      poisQuery.isFetching,
      poisQuery.isError,
      retry,
      map,
      zoom,
      profile,
      selectedPOI,
      filtersOpen,
      openFilters,
      closeFilters,
    ],
  )

  return <POIContext.Provider value={value}>{children}</POIContext.Provider>
}

export function usePOI(): POIContextValue {
  const context = useContext(POIContext)
  if (!context) {
    throw new Error('usePOI debe usarse dentro de POIProvider.')
  }
  return context
}
