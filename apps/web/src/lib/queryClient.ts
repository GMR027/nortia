import { QueryClient, onlineManager } from '@tanstack/react-query'
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister'
import { del, get, set } from 'idb-keyval'

export const QUERY_CACHE_KEY = 'nortia-query-cache-v1'
export const QUERY_CACHE_BUSTER = '2026-12-offline-data-2'

const PERSISTED_QUERY_ROOTS = new Set([
  'saved-places',
  'saved-place',
  'place-photo-urls',
  'place-markers',
  'place-marker-image-urls',
  'poi-categories',
  'vehicle-profile',
  'voice-settings',
  'marker-settings',
  'tracks',
])

export function isOfflineNow(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false
}

/**
 * En simple: con internet las consultas caducan como siempre; sin internet
 * nunca se consideran viejas y se usa lo que ya está guardado.
 */
export function offlineStaleTime(onlineMilliseconds: number): number {
  return isOfflineNow() ? Number.POSITIVE_INFINITY : onlineMilliseconds
}

export function shouldPersistQuery(query: {
  queryKey: readonly unknown[]
  state: { status: string }
}): boolean {
  if (query.state.status !== 'success') return false
  const root = query.queryKey[0]
  return typeof root === 'string' && PERSISTED_QUERY_ROOTS.has(root)
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: () => offlineStaleTime(30_000),
      gcTime: 7 * 24 * 60 * 60 * 1000,
    },
  },
})

export const queryPersister = createAsyncStoragePersister({
  storage: {
    getItem: async (key) => (await get<string>(key)) ?? null,
    setItem: async (key, value) => {
      await set(key, value)
    },
    removeItem: async (key) => {
      await del(key)
    },
  },
  key: QUERY_CACHE_KEY,
  throttleTime: 1_000,
})

if (typeof navigator !== 'undefined') {
  onlineManager.setOnline(navigator.onLine)
}
