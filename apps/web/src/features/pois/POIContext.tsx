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
import {
  bboxKey,
  cachedPoisForBounds,
  hasFreshCoverage,
  loadPoiCache,
  padBBox,
  savePoiCacheEntry,
  shiftBBox,
} from './poiCache'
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
    () =>
      activeLayers.filter((slug) =>
        categories.some((item) => item.slug === slug),
      ),
    [activeLayers, categories],
  )
  const activeCategories = useMemo(
    () =>
      categories.filter((category) =>
        activeCategorySlugs.includes(category.slug),
      ),
    [categories, activeCategorySlugs],
  )

  const [viewport, setViewport] = useState<BBox | null>(null)
  const [zoom, setZoom] = useState(0)
  const [pois, setPois] = useState<POI[]>(EMPTY_POIS)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const [cacheReady, setCacheReady] = useState(false)
  const [reloadToken, setReloadToken] = useState(0)
  const [selectedPOI, setSelectedPOI] = useState<POI | null>(null)
  const [filtersOpen, setFiltersOpen] = useState(false)

  const lastCenterRef = useRef<{ lng: number; lat: number } | null>(null)
  const panDirectionRef = useRef<'north' | 'south' | 'east' | 'west' | null>(
    null,
  )
  const fetchControllerRef = useRef<AbortController | null>(null)
  const prefetchControllerRef = useRef<AbortController | null>(null)
  const prefetchTimerRef = useRef<number | null>(null)
  const forceRefreshRef = useRef(false)
  const lastSlugKeyRef = useRef('')

  const limit = profile === 'high' ? 150 : 50
  const fetchLimit = Math.min(500, limit * 3)
  const slugKey = useMemo(
    () => [...activeCategorySlugs].sort().join(','),
    [activeCategorySlugs],
  )
  const viewportKey = viewport ? bboxKey(viewport) : ''
  const queryEnabled =
    Boolean(map) &&
    Boolean(viewport) &&
    zoom >= 10 &&
    activeCategories.length > 0

  useEffect(() => {
    if (!map) {
      setViewport(null)
      setZoom(0)
      return
    }

    let timer: number | null = null

    const update = () => {
      const bounds = map.getBounds()
      const center = map.getCenter()
      const previous = lastCenterRef.current

      if (previous) {
        const deltaLng = center.lng - previous.lng
        const deltaLat = center.lat - previous.lat
        if (
          Math.abs(deltaLng) > Math.abs(deltaLat) &&
          Math.abs(deltaLng) > 0.00001
        ) {
          panDirectionRef.current = deltaLng > 0 ? 'east' : 'west'
        } else if (Math.abs(deltaLat) > 0.00001) {
          panDirectionRef.current = deltaLat > 0 ? 'north' : 'south'
        }
      }

      lastCenterRef.current = { lng: center.lng, lat: center.lat }
      setViewport([
        roundCoordinate(bounds.getWest()),
        roundCoordinate(bounds.getSouth()),
        roundCoordinate(bounds.getEast()),
        roundCoordinate(bounds.getNorth()),
      ])
      setZoom(map.getZoom())
    }

    const schedule = () => {
      if (timer !== null) window.clearTimeout(timer)
      timer = window.setTimeout(update, 250)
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

  useEffect(() => {
    let active = true
    void loadPoiCache().then(() => {
      if (active) setCacheReady(true)
    })

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!cacheReady || !queryEnabled || !viewport) {
      fetchControllerRef.current?.abort()
      if (prefetchTimerRef.current !== null) {
        window.clearTimeout(prefetchTimerRef.current)
        prefetchTimerRef.current = null
      }
      setLoading(false)
      setError(false)
      setPois(EMPTY_POIS)
      return
    }

    const currentViewport = viewport
    const padded = padBBox(currentViewport, 0.25)
    const cached = cachedPoisForBounds(currentViewport, slugKey, limit)
    const force = forceRefreshRef.current
    forceRefreshRef.current = false

    if (lastSlugKeyRef.current !== slugKey) {
      lastSlugKeyRef.current = slugKey
      if (cached.length === 0) setPois(EMPTY_POIS)
    }

    if (hasFreshCoverage(padded, slugKey, limit) && !force) {
      fetchControllerRef.current?.abort()
      setPois(cached)
      setLoading(false)
      setError(false)
      return
    }

    if (cached.length > 0) {
      setPois(cached)
    }

    fetchControllerRef.current?.abort()
    const controller = new AbortController()
    fetchControllerRef.current = controller
    setLoading(true)
    setError(false)

    void (async () => {
      try {
        const result = await fetchPOIs(
          padded,
          activeCategories,
          controller.signal,
          fetchLimit,
        )
        if (controller.signal.aborted) return

        await savePoiCacheEntry({
          bbox: padded,
          categoryKey: slugKey,
          limit,
          pois: result.pois,
        })
        if (controller.signal.aborted) return

        setPois(cachedPoisForBounds(currentViewport, slugKey, limit))
        setLoading(false)
        setError(false)

        if (
          profile !== 'low' &&
          typeof navigator !== 'undefined' &&
          navigator.onLine
        ) {
          prefetchTimerRef.current = window.setTimeout(() => {
            const neighbor = shiftBBox(
              padded,
              panDirectionRef.current ?? 'east',
              0.65,
            )
            if (hasFreshCoverage(neighbor, slugKey, limit)) return
            if (prefetchControllerRef.current) return

            const prefetchController = new AbortController()
            prefetchControllerRef.current = prefetchController
            void fetchPOIs(
              neighbor,
              activeCategories,
              prefetchController.signal,
              fetchLimit,
            )
              .then((prefetched) =>
                savePoiCacheEntry({
                  bbox: neighbor,
                  categoryKey: slugKey,
                  limit,
                  pois: prefetched.pois,
                }),
              )
              .catch(() => {
                // La precarga es best-effort; la vista actual ya está resuelta.
              })
              .finally(() => {
                prefetchControllerRef.current = null
              })
          }, 1_200)
        }
      } catch {
        if (controller.signal.aborted) return
        setError(true)
        setLoading(false)
      }
    })()

    return () => {
      controller.abort()
      prefetchControllerRef.current?.abort()
      prefetchControllerRef.current = null
      if (prefetchTimerRef.current !== null) {
        window.clearTimeout(prefetchTimerRef.current)
        prefetchTimerRef.current = null
      }
    }
  }, [
    activeCategories,
    cacheReady,
    fetchLimit,
    limit,
    profile,
    queryEnabled,
    reloadToken,
    slugKey,
    viewportKey,
  ])

  useEffect(
    () => () => {
      fetchControllerRef.current?.abort()
      prefetchControllerRef.current?.abort()
      if (prefetchTimerRef.current !== null) {
        window.clearTimeout(prefetchTimerRef.current)
      }
    },
    [],
  )

  const retry = useCallback(() => {
    forceRefreshRef.current = true
    setReloadToken((current) => current + 1)
  }, [])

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
      loading: queryEnabled && loading,
      error: queryEnabled && error,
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
      pois,
      queryEnabled,
      loading,
      error,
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
