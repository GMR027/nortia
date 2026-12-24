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
import { useAuth } from '../auth/AuthContext'
import type { PerformanceProfile } from '../performance/profile'
import { usePerformanceProfile } from '../performance/usePerformanceProfile'
import {
  deleteCustomRegion as deleteCustomRegionRow,
  deleteOfflineDownload,
  fetchOfflineDownloads,
  fetchOfflineRegions,
  insertCustomRegion,
  saveOfflineDownload,
} from './api'
import {
  DEFAULT_TILEJSON_URL,
  MAX_REGION_BYTES,
  quotaBytesForProfile,
} from './constants'
import {
  downloadRegion,
  OfflineDownloadError,
} from './download'
import {
  offlineEntriesForUser,
  readOfflineIndex,
  removeOfflineEntry,
  subscribeOfflineIndex,
  upsertOfflineEntry,
} from './localIndex'
import { checkDownload, usedOfflineBytes } from './quota'
import { forgetOfflineCache, setOfflineProtocolUser } from './protocol'
import { cacheNameForRegion, estimateRegionBytes } from './tiles'
import type {
  CustomRegionInput,
  OfflineDownloadRow,
  OfflineLocalEntry,
  OfflineRegionRow,
  OfflineRegionState,
} from './types'
import { useOnlineStatus } from './useOnlineStatus'

type OfflineMapContextValue = {
  userId: string | null
  online: boolean
  regions: OfflineRegionState[]
  readyRegions: OfflineRegionState[]
  loading: boolean
  error: string | null
  clearError: () => void
  profile: PerformanceProfile
  quotaBytes: number
  usedBytes: number
  remainingBytes: number
  activeDownloadId: string | null
  download: (region: OfflineRegionState) => Promise<boolean>
  cancelDownload: () => void
  removeDownload: (region: OfflineRegionState) => Promise<void>
  deleteCustomRegion: (region: OfflineRegionState) => Promise<boolean>
  createCustomRegion: (
    input: CustomRegionInput,
  ) => Promise<OfflineRegionState | null>
  refresh: () => Promise<void>
}

const OfflineMapContext = createContext<OfflineMapContextValue | null>(null)

function syntheticRow(entry: OfflineLocalEntry): OfflineRegionRow {
  return {
    id: entry.regionId,
    slug: entry.slug,
    name_es: entry.nameEs,
    name_en: entry.nameEn,
    owner_id: entry.ownerId,
    min_lng: entry.minLng,
    min_lat: entry.minLat,
    max_lng: entry.maxLng,
    max_lat: entry.maxLat,
    min_zoom: entry.minZoom,
    max_zoom: entry.maxZoom,
    version: entry.version,
    size_bytes: entry.sizeBytes,
    source_url: DEFAULT_TILEJSON_URL,
    is_active: true,
  }
}

function localEntryFor(
  userId: string,
  region: OfflineRegionState,
): OfflineLocalEntry {
  return {
    userId,
    regionId: region.id,
    slug: region.slug,
    nameEs: region.name_es,
    nameEn: region.name_en,
    ownerId: region.owner_id,
    minLng: region.min_lng,
    minLat: region.min_lat,
    maxLng: region.max_lng,
    maxLat: region.max_lat,
    minZoom: region.min_zoom,
    maxZoom: region.max_zoom,
    version: region.version,
    sizeBytes: region.estimatedBytes,
    cacheName: cacheNameForRegion(userId, region.id, region.version),
    status: 'downloading',
    progress: 0,
    downloadedBytes: 0,
    totalBytes: region.estimatedBytes,
    lastError: null,
    updatedAt: new Date().toISOString(),
  }
}

export function OfflineMapProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const profile = usePerformanceProfile()
  const online = useOnlineStatus()
  const [remoteRegions, setRemoteRegions] = useState<OfflineRegionRow[]>([])
  const [serverDownloads, setServerDownloads] = useState<
    Record<string, OfflineDownloadRow>
  >({})
  const [localEntries, setLocalEntries] = useState<OfflineLocalEntry[]>(() =>
    readOfflineIndex(),
  )
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeDownloadId, setActiveDownloadId] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const activeIdRef = useRef<string | null>(null)
  const onlineRef = useRef(online)

  useEffect(() => subscribeOfflineIndex(() => setLocalEntries(readOfflineIndex())), [])

  useEffect(() => {
    setLocalEntries(readOfflineIndex())
    setOfflineProtocolUser(userId)

    return () => {
      setOfflineProtocolUser(null)
    }
  }, [userId])

  const refresh = useCallback(async () => {
    if (!userId) {
      setRemoteRegions([])
      setServerDownloads({})
      setLoading(false)
      return
    }

    setLoading(true)

    try {
      const [regions, downloads] = await Promise.all([
        fetchOfflineRegions(),
        fetchOfflineDownloads(userId),
      ])
      setRemoteRegions(regions)
      setServerDownloads(
        Object.fromEntries(
          downloads.map((download) => [download.region_id, download]),
        ),
      )
      setError(null)
    } catch {
      setError('settings:offlineLoadError')
    } finally {
      setLoading(false)
    }
  }, [userId])

  useEffect(() => {
    void refresh()
  }, [refresh])

  // Si la pestaña se cerró a mitad de una descarga, la caché parcial no sirve.
  // La marcamos como fallida para que se pueda reintentar.
  useEffect(() => {
    if (!userId) return

    const stale = offlineEntriesForUser(userId).filter(
      (entry) => entry.status === 'downloading',
    )

    for (const entry of stale) {
      if (typeof caches !== 'undefined') {
        void caches.delete(entry.cacheName).catch(() => undefined)
      }
      forgetOfflineCache(entry.cacheName)
      upsertOfflineEntry({
        ...entry,
        status: 'failed',
        progress: 0,
        downloadedBytes: 0,
        lastError: 'interrupted',
        updatedAt: new Date().toISOString(),
      })
    }
  }, [userId])

  useEffect(() => {
    if (!onlineRef.current && online) {
      void refresh()
    }
    onlineRef.current = online
  }, [online, refresh])

  const localForUser = useMemo(
    () => (userId ? offlineEntriesForUser(userId) : []),
    [localEntries, userId],
  )

  const localByRegion = useMemo(
    () => new Map(localForUser.map((entry) => [entry.regionId, entry])),
    [localForUser],
  )

  const regions = useMemo<OfflineRegionState[]>(() => {
    const rows = [...remoteRegions]
    const known = new Set(rows.map((row) => row.id))

    for (const entry of localForUser) {
      if (known.has(entry.regionId)) continue
      rows.push(syntheticRow(entry))
    }

    return rows
      .map((region) => {
        const local = localByRegion.get(region.id)
        const server = serverDownloads[region.id]
        const downloaded =
          local?.status === 'ready' && local.version === region.version
        const updateAvailable =
          local?.status === 'ready' && local.version !== region.version

        return {
          ...region,
          downloaded,
          updateAvailable,
          localStatus: local?.status ?? null,
          progress: local?.progress ?? server?.progress_percent ?? 0,
          downloadedBytes:
            local?.downloadedBytes ?? server?.downloaded_bytes ?? 0,
          estimatedBytes:
            region.size_bytes > 0
              ? region.size_bytes
              : estimateRegionBytes(region),
        }
      })
      .sort((a, b) => {
        const aCustom = a.owner_id ? 1 : 0
        const bCustom = b.owner_id ? 1 : 0
        if (aCustom !== bCustom) return aCustom - bCustom
        return a.name_es.localeCompare(b.name_es, 'es')
      })
  }, [localByRegion, localForUser, remoteRegions, serverDownloads])

  const readyRegions = useMemo(
    () => regions.filter((region) => region.downloaded),
    [regions],
  )

  const usedBytes = useMemo(
    () => (userId ? usedOfflineBytes(localForUser, userId) : 0),
    [localForUser, userId],
  )
  const quotaBytes = quotaBytesForProfile(profile)
  const remainingBytes = Math.max(0, quotaBytes - usedBytes)

  // En fila: en paralelo, un aviso de progreso podía llegar después del final y
  // dejar la descarga como pendiente en la cuenta.
  const serverWritesRef = useRef<Promise<void>>(Promise.resolve())
  const enqueueServerWrite = useCallback((write: () => Promise<void>) => {
    serverWritesRef.current = serverWritesRef.current
      .then(write)
      .catch(() => undefined)
  }, [])

  const saveServer = useCallback(
    (
      regionId: string,
      patch: Parameters<typeof saveOfflineDownload>[2],
    ) => {
      if (!userId) return
      enqueueServerWrite(() => saveOfflineDownload(userId, regionId, patch))
    },
    [enqueueServerWrite, userId],
  )

  const download = useCallback(
    async (region: OfflineRegionState): Promise<boolean> => {
      if (!userId || activeIdRef.current) return false
      if (region.downloaded) return true
      if (typeof caches === 'undefined') {
        setError('settings:offlineUnsupported')
        return false
      }

      setError(null)

      const estimate =
        region.estimatedBytes > 0
          ? region.estimatedBytes
          : estimateRegionBytes(region)
      const previous = localByRegion.get(region.id)
      const previousBytes =
        previous &&
        (previous.status === 'ready' || previous.status === 'downloading')
          ? previous.downloadedBytes
          : 0
      const effectiveUsed = Math.max(0, usedBytes - previousBytes)
      const check = checkDownload(
        { size_bytes: estimate },
        profile,
        effectiveUsed,
      )

      if (!check.allowed) {
        setError(
          check.reason === 'regionTooLarge'
            ? 'settings:offlineRegionTooLarge'
            : 'settings:offlineQuotaExceeded',
        )
        return false
      }

      // Bloqueamos el inicio antes de cualquier espera para que dos toques
      // rápidos no lancen dos descargas a la vez.
      const controller = new AbortController()
      abortRef.current = controller
      activeIdRef.current = region.id
      setActiveDownloadId(region.id)

      if (navigator.storage?.estimate) {
        try {
          const storage = await navigator.storage.estimate()
          if (
            storage.quota !== undefined &&
            storage.usage !== undefined &&
            storage.quota - storage.usage < estimate
          ) {
            abortRef.current = null
            activeIdRef.current = null
            setActiveDownloadId(null)
            setError('settings:offlineStorageUnavailable')
            return false
          }
        } catch {
          // El navegador puede no exponer la estimación; seguimos.
        }
      }

      void navigator.storage?.persist?.().catch(() => undefined)

      if (previous) {
        await caches.delete(previous.cacheName).catch(() => undefined)
        forgetOfflineCache(previous.cacheName)
      }

      const startedAt = new Date().toISOString()
      const baseEntry: OfflineLocalEntry = {
        ...localEntryFor(userId, region),
        sizeBytes: estimate,
        totalBytes: estimate,
        updatedAt: startedAt,
      }

      upsertOfflineEntry(baseEntry)
      saveServer(region.id, {
        status: 'downloading',
        progress_percent: 0,
        downloaded_bytes: 0,
        total_bytes: estimate,
        started_at: startedAt,
        completed_at: null,
        last_error: null,
      })

      let lastLocalReport = 0
      let lastServerReport = 0

      try {
        const result = await downloadRegion({
          userId,
          region: { ...region, size_bytes: estimate },
          signal: controller.signal,
          maxBytes: Math.max(
            1,
            Math.min(MAX_REGION_BYTES, quotaBytes - effectiveUsed),
          ),
          onProgress: (progress) => {
            const percent =
              progress.total > 0
                ? Math.min(
                    99,
                    Math.round((progress.completed / progress.total) * 100),
                  )
                : 0
            const now = Date.now()

            if (now - lastLocalReport > 240) {
              lastLocalReport = now
              upsertOfflineEntry({
                ...baseEntry,
                progress: percent,
                downloadedBytes: progress.bytes,
                updatedAt: new Date().toISOString(),
              })
            }

            if (now - lastServerReport > 2_000) {
              lastServerReport = now
              saveServer(region.id, {
                status: 'downloading',
                progress_percent: percent,
                downloaded_bytes: progress.bytes,
                total_bytes: estimate,
                started_at: startedAt,
              })
            }
          },
        })

        const completedAt = new Date().toISOString()
        const readyEntry: OfflineLocalEntry = {
          ...baseEntry,
          cacheName: result.cacheName,
          status: 'ready',
          progress: 100,
          downloadedBytes: result.bytes,
          totalBytes: result.bytes,
          lastError: null,
          updatedAt: completedAt,
        }
        upsertOfflineEntry(readyEntry)
        saveServer(region.id, {
          status: 'ready',
          progress_percent: 100,
          downloaded_bytes: result.bytes,
          total_bytes: result.bytes,
          started_at: startedAt,
          completed_at: completedAt,
          last_error: null,
        })
        return true
      } catch (caught) {
        const code =
          caught instanceof OfflineDownloadError ? caught.code : 'network'

        if (code === 'aborted') {
          removeOfflineEntry(userId, region.id)
          if (userId) {
            enqueueServerWrite(() => deleteOfflineDownload(userId, region.id))
          }
          return false
        }

        const failedEntry: OfflineLocalEntry = {
          ...baseEntry,
          status: 'failed',
          progress: 0,
          downloadedBytes: 0,
          lastError: code,
          updatedAt: new Date().toISOString(),
        }
        upsertOfflineEntry(failedEntry)
        saveServer(region.id, {
          status: 'failed',
          progress_percent: 0,
          downloaded_bytes: 0,
          total_bytes: estimate,
          started_at: startedAt,
          last_error: code,
        })

        setError(
          code === 'quota'
            ? 'settings:offlineQuotaExceeded'
            : code === 'storage'
              ? 'settings:offlineStorageUnavailable'
              : code === 'unsupported'
                ? 'settings:offlineUnsupported'
                : 'settings:offlineDownloadError',
        )
        return false
      } finally {
        abortRef.current = null
        activeIdRef.current = null
        setActiveDownloadId(null)
      }
    },
    [
      enqueueServerWrite,
      localByRegion,
      profile,
      quotaBytes,
      saveServer,
      usedBytes,
      userId,
    ],
  )

  const cancelDownload = useCallback(() => {
    abortRef.current?.abort()
  }, [])

  const removeDownload = useCallback(
    async (region: OfflineRegionState) => {
      if (!userId) return
      if (activeIdRef.current === region.id) {
        abortRef.current?.abort()
        return
      }

      const entry = removeOfflineEntry(userId, region.id)
      if (entry) {
        if (typeof caches !== 'undefined') {
          await caches.delete(entry.cacheName).catch(() => undefined)
        }
        forgetOfflineCache(entry.cacheName)
      }

      setError(null)
      void deleteOfflineDownload(userId, region.id).catch(() => undefined)
    },
    [userId],
  )

  const deleteCustomRegion = useCallback(
    async (region: OfflineRegionState): Promise<boolean> => {
      if (!userId || region.owner_id !== userId) return false
      if (activeIdRef.current === region.id) return false

      try {
        await removeDownload(region)
        await deleteCustomRegionRow(region.id)
        setRemoteRegions((current) =>
          current.filter((row) => row.id !== region.id),
        )
        return true
      } catch {
        setError('settings:offlineDeleteError')
        return false
      }
    },
    [removeDownload, userId],
  )

  const createCustomRegion = useCallback(
    async (input: CustomRegionInput): Promise<OfflineRegionState | null> => {
      if (!userId) return null
      if (!online) {
        setError('settings:offlineNeedsConnection')
        return null
      }

      const name = input.name.trim()
      if (!name || name.length > 80) {
        setError('settings:offlineNameRequired')
        return null
      }

      if (
        input.minLng >= input.maxLng ||
        input.minLat >= input.maxLat ||
        input.minLng < -180 ||
        input.maxLng > 180 ||
        input.minLat < -90 ||
        input.maxLat > 90
      ) {
        setError('settings:offlineInvalidArea')
        return null
      }

      const estimate = estimateRegionBytes({
        min_lng: input.minLng,
        min_lat: input.minLat,
        max_lng: input.maxLng,
        max_lat: input.maxLat,
        min_zoom: input.minZoom,
        max_zoom: input.maxZoom,
      })
      const check = checkDownload(
        { size_bytes: estimate },
        profile,
        usedBytes,
      )

      if (!check.allowed) {
        setError(
          check.reason === 'regionTooLarge'
            ? 'settings:offlineRegionTooLarge'
            : 'settings:offlineQuotaExceeded',
        )
        return null
      }

      try {
        const row = await insertCustomRegion(userId, input, estimate)
        const state: OfflineRegionState = {
          ...row,
          downloaded: false,
          updateAvailable: false,
          localStatus: null,
          progress: 0,
          downloadedBytes: 0,
          estimatedBytes: estimate,
        }
        setRemoteRegions((current) => [...current, row])
        setError(null)
        void download(state)
        return state
      } catch {
        setError('settings:offlineCustomError')
        return null
      }
    },
    [download, online, profile, usedBytes, userId],
  )

  const clearError = useCallback(() => setError(null), [])

  const value = useMemo<OfflineMapContextValue>(
    () => ({
      userId,
      online,
      regions,
      readyRegions,
      loading,
      error,
      clearError,
      profile,
      quotaBytes,
      usedBytes,
      remainingBytes,
      activeDownloadId,
      download,
      cancelDownload,
      removeDownload,
      deleteCustomRegion,
      createCustomRegion,
      refresh,
    }),
    [
      activeDownloadId,
      cancelDownload,
      clearError,
      createCustomRegion,
      deleteCustomRegion,
      download,
      error,
      loading,
      online,
      profile,
      quotaBytes,
      readyRegions,
      refresh,
      regions,
      remainingBytes,
      removeDownload,
      usedBytes,
      userId,
    ],
  )

  return (
    <OfflineMapContext.Provider value={value}>
      {children}
    </OfflineMapContext.Provider>
  )
}

export function useOfflineMap(): OfflineMapContextValue {
  const context = useContext(OfflineMapContext)
  if (!context) {
    throw new Error(
      'useOfflineMap debe usarse dentro de OfflineMapProvider.',
    )
  }
  return context
}
