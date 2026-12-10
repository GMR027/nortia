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
import { useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../auth/AuthContext'
import { upsertSavedPlace } from './api'
import { placeErrorKey } from './errors'
import {
  deletePlaceDraft,
  deletePlaceDrafts,
  getPlaceDrafts,
  putPlaceDraft,
} from './offline/db'
import { uploadPlacePhotos } from './photos'
import type { PendingPhoto, PlaceDraft, PlaceInput } from './types'

type OfflinePlacesContextValue = {
  drafts: PlaceDraft[]
  pendingCount: number
  loaded: boolean
  syncing: boolean
  syncError: string | null
  saveDraft: (
    id: string,
    payload: PlaceInput,
    photos: PendingPhoto[],
  ) => Promise<PlaceDraft>
  removeDraft: (id: string) => Promise<void>
  clearDrafts: () => Promise<void>
  syncNow: () => Promise<void>
}

const OfflinePlacesContext =
  createContext<OfflinePlacesContextValue | null>(null)

export function OfflinePlacesProvider({ children }: { children: ReactNode }) {
  const { user, isVerified } = useAuth()
  const queryClient = useQueryClient()
  const [drafts, setDrafts] = useState<PlaceDraft[]>([])
  const [loaded, setLoaded] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [syncError, setSyncError] = useState<string | null>(null)
  const syncingRef = useRef(false)

  const refreshDrafts = useCallback(async () => {
    if (!user) {
      setDrafts([])
      setLoaded(true)
      return
    }

    try {
      setDrafts(await getPlaceDrafts(user.id))
    } finally {
      setLoaded(true)
    }
  }, [user])

  useEffect(() => {
    setLoaded(false)
    void refreshDrafts()
  }, [refreshDrafts])

  const saveDraft = useCallback(
    async (id: string, payload: PlaceInput, photos: PendingPhoto[]) => {
      if (!user) throw new Error('saveError')

      const now = new Date().toISOString()
      const draft: PlaceDraft = {
        id,
        userId: user.id,
        payload,
        photos,
        status: 'pending',
        error: null,
        createdAt: now,
        updatedAt: now,
      }

      await putPlaceDraft(draft)
      await refreshDrafts()
      return draft
    },
    [refreshDrafts, user],
  )

  const removeDraft = useCallback(
    async (id: string) => {
      await deletePlaceDraft(id)
      await refreshDrafts()
    },
    [refreshDrafts],
  )

  const clearDrafts = useCallback(async () => {
    if (!user) return
    await deletePlaceDrafts(user.id)
    await refreshDrafts()
  }, [refreshDrafts, user])

  const syncNow = useCallback(async () => {
    if (syncingRef.current || !user || !isVerified) return
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSyncError('offline')
      return
    }

    syncingRef.current = true
    setSyncing(true)
    setSyncError(null)

    try {
      const pending = await getPlaceDrafts(user.id)

      for (const draft of pending) {
        try {
          await putPlaceDraft({ ...draft, status: 'syncing', error: null })
          await upsertSavedPlace(draft.id, user.id, draft.payload)

          const { failed } = await uploadPlacePhotos(
            user.id,
            draft.id,
            draft.photos,
          )

          if (failed.length > 0) {
            await putPlaceDraft({
              ...draft,
              photos: failed,
              status: 'error',
              error: 'photosPending',
              updatedAt: new Date().toISOString(),
            })
            setSyncError('photosPending')
            continue
          }

          await deletePlaceDraft(draft.id)
        } catch (error) {
          await putPlaceDraft({
            ...draft,
            status: 'error',
            error: placeErrorKey(error, 'syncError'),
            updatedAt: new Date().toISOString(),
          })
          setSyncError(placeErrorKey(error, 'syncError'))
          if (!navigator.onLine) break
        }
      }

      await refreshDrafts()
      await queryClient.invalidateQueries({
        queryKey: ['saved-places', user.id],
      })
      await queryClient.invalidateQueries({ queryKey: ['saved-place'] })
    } finally {
      syncingRef.current = false
      setSyncing(false)
    }
  }, [isVerified, queryClient, refreshDrafts, user])

  useEffect(() => {
    if (!loaded || !drafts.length || !isVerified) return
    if (typeof navigator !== 'undefined' && navigator.onLine) {
      void syncNow()
    }
  }, [drafts.length, isVerified, loaded, syncNow])

  useEffect(() => {
    const onOnline = () => {
      void syncNow()
    }

    window.addEventListener('online', onOnline)
    return () => window.removeEventListener('online', onOnline)
  }, [syncNow])

  const value = useMemo<OfflinePlacesContextValue>(
    () => ({
      drafts,
      pendingCount: drafts.length,
      loaded,
      syncing,
      syncError,
      saveDraft,
      removeDraft,
      clearDrafts,
      syncNow,
    }),
    [
      drafts,
      loaded,
      syncing,
      syncError,
      saveDraft,
      removeDraft,
      clearDrafts,
      syncNow,
    ],
  )

  return (
    <OfflinePlacesContext.Provider value={value}>
      {children}
    </OfflinePlacesContext.Provider>
  )
}

export function useOfflinePlaces(): OfflinePlacesContextValue {
  const context = useContext(OfflinePlacesContext)
  if (!context) {
    throw new Error(
      'useOfflinePlaces debe usarse dentro de OfflinePlacesProvider.',
    )
  }
  return context
}
