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
import { isNetworkError, placeErrorKey } from './errors'
import {
  deletePlaceDraft,
  deletePlaceDrafts,
  getPlaceDrafts,
  putPlaceDraft,
} from './offline/db'
import { clearPlacePhotoCache } from './photoCache'
import { uploadPlacePhoto } from './photos'
import {
  deleteQueuedPhoto,
  deleteQueuedPhotosForPlace,
  deleteQueuedPhotosForUser,
  listQueuedPhotos,
  localQueuedPhotos,
  pendingQueuedPhotos,
  putQueuedPhoto,
  updateQueuedPhoto,
  type QueuedPhoto,
} from './photoQueue'
import { insertTrack } from '../tracks/api'
import {
  deleteLocalTrack,
  deleteLocalTracksForUser,
  deleteTrackDraft,
  getTrackDraft,
  listLocalTracks,
  putLocalTrack,
  putTrackDraft,
  updateLocalTrack,
} from '../tracks/queue'
import type {
  LocalTrack,
  RecordedTrack,
  TrackDraft,
  TrackMode,
  TrackWaypoint,
} from '../tracks/types'
import type {
  PendingPhoto,
  PlaceDraft,
  PlaceInput,
  StoredPlaceDraft,
} from './types'

type OfflinePlacesContextValue = {
  drafts: PlaceDraft[]
  queuedPhotos: QueuedPhoto[]
  tracks: LocalTrack[]
  trackDraft: TrackDraft | null
  pendingPhotoCount: number
  localPhotoCount: number
  pendingTrackCount: number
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
  clearLocalData: () => Promise<void>
  queuePhotos: (placeId: string, photos: PendingPhoto[]) => Promise<void>
  removeQueuedPhoto: (photoId: string) => Promise<void>
  removePhotosForPlace: (placeId: string) => Promise<void>
  setPhotoLocalOnly: (photoId: string, localOnly: boolean) => Promise<void>
  retryPhoto: (photoId: string) => Promise<void>
  saveTrack: (
    name: string,
    mode: TrackMode,
    recorded: RecordedTrack,
  ) => Promise<LocalTrack>
  saveTrackDraft: (
    draft: Omit<TrackDraft, 'userId' | 'updatedAt'>,
  ) => Promise<void>
  clearTrackDraft: () => Promise<void>
  removeLocalTrack: (trackId: string) => Promise<void>
  syncNow: () => Promise<void>
}

const OfflinePlacesContext =
  createContext<OfflinePlacesContextValue | null>(null)

function toPendingPhoto(photo: QueuedPhoto): PendingPhoto {
  return {
    id: photo.id,
    blob: photo.blob,
    fileName: photo.fileName,
    mimeType: photo.mimeType,
    sizeBytes: photo.sizeBytes,
    localOnly: photo.localOnly,
  }
}

function hydrateDraft(
  draft: StoredPlaceDraft,
  photosById: Map<string, QueuedPhoto>,
): PlaceDraft {
  return {
    id: draft.id,
    userId: draft.userId,
    payload: draft.payload,
    photos: draft.photoIds
      .map((id) => photosById.get(id))
      .filter((photo): photo is QueuedPhoto => Boolean(photo))
      .map(toPendingPhoto),
    status: draft.status,
    error: draft.error,
    createdAt: draft.createdAt,
    updatedAt: draft.updatedAt,
  }
}

export function OfflinePlacesProvider({ children }: { children: ReactNode }) {
  const { user, isVerified } = useAuth()
  const queryClient = useQueryClient()
  const [drafts, setDrafts] = useState<PlaceDraft[]>([])
  const [queuedPhotos, setQueuedPhotos] = useState<QueuedPhoto[]>([])
  const [tracks, setTracks] = useState<LocalTrack[]>([])
  const [trackDraft, setTrackDraft] = useState<TrackDraft | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [syncError, setSyncError] = useState<string | null>(null)
  const syncingRef = useRef(false)

  const refreshData = useCallback(async () => {
    if (!user) {
      setDrafts([])
      setQueuedPhotos([])
      setTracks([])
      setTrackDraft(null)
      setLoaded(true)
      return
    }

    try {
      const stored = await getPlaceDrafts(user.id)
      const normalized: StoredPlaceDraft[] = []
      const now = new Date().toISOString()

      for (const draft of stored) {
        let photoIds = Array.isArray(draft.photoIds) ? [...draft.photoIds] : []

        // Migración de borradores antiguos: los blobs pasan a idb-keyval.
        if (Array.isArray(draft.photos) && draft.photos.length > 0) {
          for (const photo of draft.photos) {
            if (!photoIds.includes(photo.id)) {
              await putQueuedPhoto({
                ...photo,
                userId: user.id,
                placeId: draft.id,
                localOnly: Boolean(photo.localOnly),
                status: photo.localOnly ? 'local' : 'pending',
                error: null,
                createdAt: draft.createdAt || now,
                updatedAt: now,
              })
              photoIds.push(photo.id)
            }
          }
          const { photos: _legacyPhotos, ...rest } = draft
          const migrated: StoredPlaceDraft = { ...rest, photoIds }
          await putPlaceDraft(migrated)
          normalized.push(migrated)
          continue
        }

        if (!Array.isArray(draft.photoIds)) {
          photoIds = []
          await putPlaceDraft({ ...draft, photoIds })
        }
        normalized.push({ ...draft, photoIds })
      }

      const [photos, localTracks, draft] = await Promise.all([
        listQueuedPhotos(user.id),
        listLocalTracks(user.id),
        // Un borrador ilegible no debe esconder el resto de pendientes.
        getTrackDraft(user.id).catch(() => null),
      ])
      const photosById = new Map(photos.map((photo) => [photo.id, photo]))
      setQueuedPhotos(photos)
      setTracks(localTracks)
      setTrackDraft(draft)
      setDrafts(normalized.map((draft) => hydrateDraft(draft, photosById)))
    } finally {
      setLoaded(true)
    }
  }, [user])

  useEffect(() => {
    setLoaded(false)
    void refreshData()
  }, [refreshData])

  const saveDraft = useCallback(
    async (id: string, payload: PlaceInput, photos: PendingPhoto[]) => {
      if (!user) throw new Error('saveError')

      const now = new Date().toISOString()
      const photoIds: string[] = []

      for (const photo of photos) {
        await putQueuedPhoto({
          ...photo,
          userId: user.id,
          placeId: id,
          localOnly: Boolean(photo.localOnly),
          status: photo.localOnly ? 'local' : 'pending',
          error: null,
          createdAt: now,
          updatedAt: now,
        })
        photoIds.push(photo.id)
      }

      const draft: StoredPlaceDraft = {
        id,
        userId: user.id,
        payload,
        photoIds,
        status: 'pending',
        error: null,
        createdAt: now,
        updatedAt: now,
      }

      await putPlaceDraft(draft)
      await refreshData()
      return { ...draft, photos }
    },
    [refreshData, user],
  )

  const removeDraft = useCallback(
    async (id: string) => {
      if (!user) return
      await deleteQueuedPhotosForPlace(user.id, id)
      await deletePlaceDraft(id)
      await refreshData()
    },
    [refreshData, user],
  )

  const clearDrafts = useCallback(async () => {
    if (!user) return

    const stored = await getPlaceDrafts(user.id)
    for (const draft of stored) {
      await deleteQueuedPhotosForPlace(user.id, draft.id)
    }
    await deletePlaceDrafts(user.id)
    await refreshData()
  }, [refreshData, user])

  const clearLocalData = useCallback(async () => {
    if (!user) return
    await deleteQueuedPhotosForUser(user.id)
    await deleteLocalTracksForUser(user.id)
    await clearPlacePhotoCache()
    await deletePlaceDrafts(user.id)
    await refreshData()
  }, [refreshData, user])

  const queuePhotos = useCallback(
    async (placeId: string, photos: PendingPhoto[]) => {
      if (!user || !photos.length) return

      const now = new Date().toISOString()
      for (const photo of photos) {
        await putQueuedPhoto({
          ...photo,
          userId: user.id,
          placeId,
          localOnly: Boolean(photo.localOnly),
          status: photo.localOnly ? 'local' : 'pending',
          error: null,
          createdAt: now,
          updatedAt: now,
        })
      }

      await refreshData()

      if (navigator.onLine) {
        void syncNowRef.current()
      }
    },
    [refreshData, user],
  )

  const removeQueuedPhoto = useCallback(
    async (photoId: string) => {
      if (!user) return
      await deleteQueuedPhoto(user.id, photoId)
      await refreshData()
    },
    [refreshData, user],
  )

  const removePhotosForPlace = useCallback(
    async (placeId: string) => {
      if (!user) return
      await deleteQueuedPhotosForPlace(user.id, placeId)
      await refreshData()
    },
    [refreshData, user],
  )

  const setPhotoLocalOnly = useCallback(
    async (photoId: string, localOnly: boolean) => {
      if (!user) return
      await updateQueuedPhoto(user.id, photoId, {
        localOnly,
        status: localOnly ? 'local' : 'pending',
        error: null,
      })
      await refreshData()
      if (!localOnly && navigator.onLine) {
        void syncNowRef.current()
      }
    },
    [refreshData, user],
  )

  const retryPhoto = useCallback(
    async (photoId: string) => {
      if (!user) return
      await updateQueuedPhoto(user.id, photoId, {
        status: 'pending',
        error: null,
      })
      await refreshData()
      if (navigator.onLine) {
        void syncNowRef.current()
      }
    },
    [refreshData, user],
  )

  const saveTrack = useCallback(
    async (name: string, mode: TrackMode, recorded: RecordedTrack) => {
      if (!user) throw new Error('saveError')

      const now = new Date().toISOString()
      const track: LocalTrack = {
        id: crypto.randomUUID(),
        userId: user.id,
        name: name.trim() || `Recorrido ${now.slice(0, 10)}`,
        mode,
        startedAt: recorded.startedAt,
        endedAt: recorded.endedAt,
        distanceM: recorded.distanceM,
        ascentM: recorded.ascentM,
        durationS: recorded.durationS,
        points: recorded.points,
        elevationProfile: recorded.elevationProfile,
        waypoints: (recorded.waypoints ?? []) as TrackWaypoint[],
        status: 'pending',
        error: null,
        createdAt: now,
        updatedAt: now,
      }

      await putLocalTrack(track)
      // El recorrido ya está a salvo: si no se borra el borrador, no es un error.
      await deleteTrackDraft(user.id).catch(() => undefined)
      setTrackDraft(null)
      await refreshData()
      if (navigator.onLine) {
        void syncNowRef.current()
      }
      return track
    },
    [refreshData, user],
  )

  const saveTrackDraft = useCallback(
    async (draft: Omit<TrackDraft, 'userId' | 'updatedAt'>) => {
      if (!user) return
      const next: TrackDraft = {
        ...draft,
        userId: user.id,
        updatedAt: new Date().toISOString(),
      }
      await putTrackDraft(next)
      setTrackDraft(next)
    },
    [user],
  )

  const clearTrackDraft = useCallback(async () => {
    if (!user) return
    await deleteTrackDraft(user.id)
    setTrackDraft(null)
  }, [user])

  const removeLocalTrack = useCallback(
    async (trackId: string) => {
      if (!user) return
      await deleteLocalTrack(user.id, trackId)
      await refreshData()
    },
    [refreshData, user],
  )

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
      const storedDrafts = await getPlaceDrafts(user.id)
      const failedPlaceIds = new Set<string>()
      const processedPhotoIds = new Set<string>()
      let networkError = false

      for (const draft of storedDrafts) {
        try {
          await putPlaceDraft({ ...draft, status: 'syncing', error: null })
          await upsertSavedPlace(draft.id, user.id, draft.payload)
        } catch (error) {
          failedPlaceIds.add(draft.id)
          await putPlaceDraft({
            ...draft,
            status: 'error',
            error: placeErrorKey(error, 'syncError'),
            updatedAt: new Date().toISOString(),
          })
          setSyncError(placeErrorKey(error, 'syncError'))
          if (isNetworkError(error)) {
            networkError = true
            break
          }
          continue
        }

        const photos = await listQueuedPhotos(user.id)
        const draftPhotos = photos.filter(
          (photo) => photo.placeId === draft.id && !photo.localOnly,
        )

        for (const photo of draftPhotos) {
          processedPhotoIds.add(photo.id)
          await updateQueuedPhoto(user.id, photo.id, {
            status: 'uploading',
            error: null,
          })
          try {
            await uploadPlacePhoto(user.id, draft.id, photo)
            await deleteQueuedPhoto(user.id, photo.id)
          } catch (error) {
            await updateQueuedPhoto(user.id, photo.id, {
              status: 'failed',
              error: placeErrorKey(error, 'photoUploadError'),
            })
            setSyncError(placeErrorKey(error, 'photoUploadError'))
            if (isNetworkError(error)) {
              networkError = true
              break
            }
          }
        }

        // El lugar ya existe. Las fotos que fallen o sean solo locales se
        // quedan en la cola, pero el borrador del lugar ya no hace falta.
        await deletePlaceDraft(draft.id)
        if (networkError) break
      }

      if (!networkError) {
        const photos = await listQueuedPhotos(user.id)
        for (const photo of photos) {
          if (
            photo.localOnly ||
            failedPlaceIds.has(photo.placeId) ||
            processedPhotoIds.has(photo.id)
          ) {
            continue
          }

          await updateQueuedPhoto(user.id, photo.id, {
            status: 'uploading',
            error: null,
          })
          try {
            await uploadPlacePhoto(user.id, photo.placeId, photo)
            await deleteQueuedPhoto(user.id, photo.id)
          } catch (error) {
            await updateQueuedPhoto(user.id, photo.id, {
              status: 'failed',
              error: placeErrorKey(error, 'photoUploadError'),
            })
            setSyncError(placeErrorKey(error, 'photoUploadError'))
            if (isNetworkError(error)) break
          }
        }
      }

      if (!networkError) {
        const localTracks = await listLocalTracks(user.id)
        for (const track of localTracks) {
          await updateLocalTrack(user.id, track.id, {
            status: 'syncing',
            error: null,
          })
          try {
            await insertTrack(user.id, track)
            await deleteLocalTrack(user.id, track.id)
          } catch (error) {
            await updateLocalTrack(user.id, track.id, {
              status: 'failed',
              error: placeErrorKey(error, 'syncError'),
            })
            setSyncError(placeErrorKey(error, 'syncError'))
            if (isNetworkError(error)) break
          }
        }
      }

      await refreshData()
      await queryClient.invalidateQueries({
        queryKey: ['saved-places', user.id],
      })
      await queryClient.invalidateQueries({ queryKey: ['saved-place'] })
      await queryClient.invalidateQueries({ queryKey: ['place-photo-urls'] })
      await queryClient.invalidateQueries({ queryKey: ['tracks', user.id] })
    } finally {
      syncingRef.current = false
      setSyncing(false)
    }
  }, [isVerified, queryClient, refreshData, user])

  const syncNowRef = useRef(syncNow)
  syncNowRef.current = syncNow

  const pendingPhotos = useMemo(
    () => pendingQueuedPhotos(queuedPhotos),
    [queuedPhotos],
  )
  const localPhotos = useMemo(
    () => localQueuedPhotos(queuedPhotos),
    [queuedPhotos],
  )
  const pendingCount =
    drafts.length + pendingPhotos.length + tracks.length

  useEffect(() => {
    if (!loaded || !isVerified || syncError) return
    if (pendingCount === 0) return
    if (typeof navigator !== 'undefined' && navigator.onLine) {
      void syncNow()
    }
  }, [isVerified, loaded, pendingCount, syncError, syncNow])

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
      queuedPhotos,
      tracks,
      trackDraft,
      pendingPhotoCount: pendingPhotos.length,
      localPhotoCount: localPhotos.length,
      pendingTrackCount: tracks.length,
      pendingCount,
      loaded,
      syncing,
      syncError,
      saveDraft,
      removeDraft,
      clearDrafts,
      clearLocalData,
      queuePhotos,
      removeQueuedPhoto,
      removePhotosForPlace,
      setPhotoLocalOnly,
      retryPhoto,
      saveTrack,
      saveTrackDraft,
      clearTrackDraft,
      removeLocalTrack,
      syncNow,
    }),
    [
      clearDrafts,
      clearLocalData,
      clearTrackDraft,
      drafts,
      loaded,
      localPhotos.length,
      pendingCount,
      pendingPhotos.length,
      queuePhotos,
      queuedPhotos,
      removeDraft,
      removeLocalTrack,
      removePhotosForPlace,
      removeQueuedPhoto,
      retryPhoto,
      saveDraft,
      saveTrack,
      saveTrackDraft,
      setPhotoLocalOnly,
      syncError,
      syncing,
      syncNow,
      trackDraft,
      tracks,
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
