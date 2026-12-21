import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { offlineStaleTime } from '../../lib/queryClient'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../auth/AuthContext'
import {
  cacheMarkerBlob,
  deleteMarkerBlob,
  readMarkerBlob,
} from '../marker/cache'
import {
  MarkerImageError,
  type PreparedMarkerImage,
} from '../marker/image'
import {
  FALLBACK_POI_CATEGORIES,
  categorySchema,
  usePOICategories,
} from '../pois/categories'
import type { POICategory } from '../pois/types'
import { PlaceError, isNetworkError } from './errors'

const MARKER_BUCKET = 'markers'
const SIGNED_URL_TTL_SECONDS = 60 * 60
const PERSONAL_MARKER_SELECT =
  'id, slug, name_es, name_en, icon, sort_order, osm_tags, user_id, image_path'

export const MAX_PLACE_MARKERS = 50
export const MAX_PLACE_MARKER_NAME_LENGTH = 40

export const PLACE_MARKERS_QUERY_KEY = 'place-markers'
export const PLACE_MARKER_IMAGE_URLS_QUERY_KEY = 'place-marker-image-urls'

export type PlaceMarkerInput = {
  name: string
  icon: string
  image: PreparedMarkerImage | null
}

export type PlaceMarkerUpdateInput = PlaceMarkerInput & {
  removeImage: boolean
}

function throwMarkerDbError(
  error: unknown,
  fallback: 'saveError' | 'deleteError' | 'loadError',
): never {
  if (isNetworkError(error)) throw error
  throw new PlaceError(fallback)
}

function randomId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

/**
 * Ruta privada de la imagen de un marcador personal dentro del bucket
 * `markers`: `<user_id>/place-markers/<category_id>-<uuid>.png`.
 */
export function buildPlaceMarkerImagePath(
  userId: string,
  markerId: string,
  fileId: string = randomId(),
): string {
  return `${userId}/place-markers/${markerId}-${fileId}.png`
}

function parsePersonalMarker(data: unknown): POICategory {
  const parsed = categorySchema.safeParse(data)
  if (!parsed.success) throw new PlaceError('saveError')
  return parsed.data
}

export async function fetchPersonalPlaceMarkers(
  userId: string,
): Promise<POICategory[]> {
  const { data, error } = await supabase
    .from('poi_categories')
    .select(PERSONAL_MARKER_SELECT)
    .eq('user_id', userId)
    .order('created_at', { ascending: true })

  if (error) throwMarkerDbError(error, 'loadError')

  const parsed = z.array(categorySchema).safeParse(data ?? [])
  if (!parsed.success) throw new PlaceError('loadError')
  return parsed.data
}

export function usePersonalPlaceMarkers() {
  const { user, isVerified } = useAuth()

  return useQuery({
    queryKey: [PLACE_MARKERS_QUERY_KEY, user?.id],
    queryFn: () => fetchPersonalPlaceMarkers(user!.id),
    enabled: Boolean(user) && isVerified,
    staleTime: offlineStaleTime(0),
    refetchOnWindowFocus: false,
  })
}

const EMPTY_PERSONAL_CATEGORIES: POICategory[] = []

export function usePlaceCategories() {
  const globalQuery = usePOICategories()
  const personalQuery = usePersonalPlaceMarkers()

  const globalCategories = globalQuery.data ?? FALLBACK_POI_CATEGORIES
  const personalCategories = personalQuery.data ?? EMPTY_PERSONAL_CATEGORIES

  const categories = useMemo(
    () => [...globalCategories, ...personalCategories],
    [globalCategories, personalCategories],
  )

  return {
    categories,
    globalCategories,
    personalCategories,
    isLoading: globalQuery.isLoading || personalQuery.isLoading,
  }
}

async function createMarkerSignedUrls(
  paths: string[],
): Promise<Record<string, string>> {
  const { data, error } = await supabase.storage
    .from(MARKER_BUCKET)
    .createSignedUrls(paths, SIGNED_URL_TTL_SECONDS)

  if (error) {
    if (isNetworkError(error)) throw error
    return {}
  }

  return Object.fromEntries(
    (data ?? [])
      .filter((item) => item.signedUrl)
      .map((item) => [item.path, item.signedUrl as string]),
  )
}

export function usePlaceMarkerImageUrls(paths: string[]) {
  const uniquePaths = useMemo(
    () => [...new Set(paths.filter(Boolean))].sort(),
    // La lista de rutas suele recrearse en cada render; comparamos su contenido.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [paths.join('|')],
  )

  return useQuery({
    queryKey: [PLACE_MARKER_IMAGE_URLS_QUERY_KEY, uniquePaths],
    queryFn: () => createMarkerSignedUrls(uniquePaths),
    enabled: uniquePaths.length > 0,
    staleTime: offlineStaleTime(50 * 60_000),
    gcTime: 60 * 60_000,
    refetchOnWindowFocus: false,
  })
}

function useOnline() {
  const [online, setOnline] = useState(
    () => (typeof navigator === 'undefined' ? true : navigator.onLine),
  )

  useEffect(() => {
    const onOnline = () => setOnline(true)
    const onOffline = () => setOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  return online
}

/**
 * Devuelve una URL para mostrar la imagen de un marcador: la firmada cuando
 * hay red y una copia local en IndexedDB cuando no la hay.
 */
export function useMarkerImageDisplayUrl(
  path: string | null | undefined,
): string | null {
  const { user } = useAuth()
  const userId = user?.id
  const online = useOnline()
  const paths = useMemo(() => (path ? [path] : []), [path])
  const query = usePlaceMarkerImageUrls(paths)
  const signedUrl = path ? (query.data?.[path] ?? null) : null
  const [offlineUrl, setOfflineUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!path || !userId) {
      setOfflineUrl(null)
      return
    }

    let active = true
    let objectUrl: string | null = null

    if (online && signedUrl) {
      void fetch(signedUrl)
        .then((response) => (response.ok ? response.blob() : null))
        .then((blob) => {
          if (blob) return cacheMarkerBlob(userId, path, blob)
          return undefined
        })
        .catch(() => undefined)
      setOfflineUrl(null)
      return () => {
        active = false
      }
    }

    void readMarkerBlob(userId, path).then((blob) => {
      if (!active) return
      if (!blob) {
        setOfflineUrl(null)
        return
      }
      objectUrl = URL.createObjectURL(blob)
      setOfflineUrl(objectUrl)
    })

    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [online, path, signedUrl, userId])

  if (!path) return null
  return online ? (signedUrl ?? offlineUrl) : offlineUrl
}

/**
 * Carga las imágenes de marcadores como blobs locales para poder rasterizarlas
 * en el mapa (incluso sin conexión).
 */
export function useMarkerImageBlobUrls(
  paths: string[],
): Record<string, string> {
  const { user } = useAuth()
  const userId = user?.id
  const online = useOnline()
  const pathsKey = [...new Set(paths.filter(Boolean))].sort().join('|')
  const uniquePaths = useMemo(
    () => (pathsKey ? pathsKey.split('|') : []),
    [pathsKey],
  )
  const query = usePlaceMarkerImageUrls(uniquePaths)
  const signedUrls = query.data
  const [blobUrls, setBlobUrls] = useState<Record<string, string>>({})
  const blobUrlsRef = useRef<Record<string, string>>({})

  useEffect(() => {
    if (!userId || uniquePaths.length === 0) {
      for (const url of Object.values(blobUrlsRef.current)) {
        URL.revokeObjectURL(url)
      }
      blobUrlsRef.current = {}
      setBlobUrls({})
      return
    }

    let cancelled = false
    const created: string[] = []

    const run = async () => {
      const next: Record<string, string> = {}

      for (const path of uniquePaths) {
        if (cancelled) break

        const existing = blobUrlsRef.current[path]
        if (existing) {
          next[path] = existing
          continue
        }

        let blob = await readMarkerBlob(userId, path)
        const signedUrl = signedUrls?.[path]
        if (!blob && online && signedUrl) {
          try {
            const response = await fetch(signedUrl)
            if (response.ok) {
              blob = await response.blob()
              await cacheMarkerBlob(userId, path, blob)
            }
          } catch {
            // Sin red o URL caducada: se usa el icono integrado.
          }
        }

        if (blob) {
          const url = URL.createObjectURL(blob)
          created.push(url)
          next[path] = url
        }
      }

      if (cancelled) {
        for (const url of created) URL.revokeObjectURL(url)
        return
      }

      for (const [path, url] of Object.entries(blobUrlsRef.current)) {
        if (!next[path]) URL.revokeObjectURL(url)
      }
      blobUrlsRef.current = next
      setBlobUrls(next)
    }

    void run()
    return () => {
      cancelled = true
    }
  }, [online, signedUrls, uniquePaths, userId])

  useEffect(() => {
    return () => {
      for (const url of Object.values(blobUrlsRef.current)) {
        URL.revokeObjectURL(url)
      }
      blobUrlsRef.current = {}
    }
  }, [])

  return blobUrls
}

async function uploadMarkerImageBlob(
  userId: string,
  path: string,
  blob: Blob,
): Promise<void> {
  const { error } = await supabase.storage.from(MARKER_BUCKET).upload(
    path,
    blob,
    {
      contentType: 'image/png',
      cacheControl: '3600',
      upsert: false,
    },
  )

  if (error) {
    throw new MarkerImageError('markerUploadError')
  }

  await cacheMarkerBlob(userId, path, blob)
}

async function removeStoredMarkerImage(
  userId: string,
  path: string,
): Promise<void> {
  await deleteMarkerBlob(userId, path)
  try {
    await supabase.storage.from(MARKER_BUCKET).remove([path])
  } catch {
    // Si el archivo ya no existe, el marcador se borra igualmente.
  }
}

export async function createPlaceMarker(
  userId: string,
  input: PlaceMarkerInput,
): Promise<POICategory> {
  const id = randomId()
  const name = input.name.trim()
  let imagePath: string | null = null

  if (input.image) {
    imagePath = buildPlaceMarkerImagePath(userId, id)
    await uploadMarkerImageBlob(userId, imagePath, input.image.blob)
  }

  const { data, error } = await supabase
    .from('poi_categories')
    .insert({
      id,
      user_id: userId,
      slug: `personal-${id}`,
      name_es: name,
      name_en: name,
      icon: input.icon,
      sort_order: 0,
      is_active: true,
      osm_tags: {},
      image_path: imagePath,
    })
    .select(PERSONAL_MARKER_SELECT)
    .single()

  if (error || !data) {
    if (imagePath) await removeStoredMarkerImage(userId, imagePath)
    throwMarkerDbError(error ?? new PlaceError('saveError'), 'saveError')
  }

  return parsePersonalMarker(data)
}

export async function updatePlaceMarker(
  userId: string,
  marker: POICategory,
  input: PlaceMarkerUpdateInput,
): Promise<POICategory> {
  if (!marker.id) throw new PlaceError('saveError')

  const previousPath = marker.image_path ?? null
  const name = input.name.trim()
  let nextPath = previousPath
  let uploadedPath: string | null = null

  if (input.image) {
    uploadedPath = buildPlaceMarkerImagePath(userId, marker.id)
    await uploadMarkerImageBlob(userId, uploadedPath, input.image.blob)
    nextPath = uploadedPath
  } else if (input.removeImage) {
    nextPath = null
  }

  const { data, error } = await supabase
    .from('poi_categories')
    .update({
      name_es: name,
      name_en: name,
      icon: input.icon,
      image_path: nextPath,
    })
    .eq('id', marker.id)
    .eq('user_id', userId)
    .select(PERSONAL_MARKER_SELECT)
    .maybeSingle()

  if (error || !data) {
    if (uploadedPath) await removeStoredMarkerImage(userId, uploadedPath)
    throwMarkerDbError(error ?? new PlaceError('saveError'), 'saveError')
  }

  if (previousPath && previousPath !== nextPath) {
    await removeStoredMarkerImage(userId, previousPath)
  }

  return parsePersonalMarker(data)
}

export async function deletePlaceMarker(
  userId: string,
  marker: POICategory,
): Promise<void> {
  if (!marker.id) return

  const { error } = await supabase
    .from('poi_categories')
    .delete()
    .eq('id', marker.id)
    .eq('user_id', userId)

  if (error) throwMarkerDbError(error, 'deleteError')

  if (marker.image_path) {
    await removeStoredMarkerImage(userId, marker.image_path)
  }
}

function invalidatePlaceMarkerQueries(
  queryClient: ReturnType<typeof useQueryClient>,
  userId: string,
): void {
  void queryClient.invalidateQueries({
    queryKey: [PLACE_MARKERS_QUERY_KEY, userId],
  })
  void queryClient.invalidateQueries({
    queryKey: [PLACE_MARKER_IMAGE_URLS_QUERY_KEY],
  })
  void queryClient.invalidateQueries({ queryKey: ['saved-places', userId] })
  void queryClient.invalidateQueries({ queryKey: ['saved-place'] })
}

export function useCreatePlaceMarker() {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: PlaceMarkerInput) => {
      if (!user) throw new PlaceError('saveError')
      return createPlaceMarker(user.id, input)
    },
    onSuccess: () => {
      if (user) invalidatePlaceMarkerQueries(queryClient, user.id)
    },
  })
}

export function useUpdatePlaceMarker() {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      marker,
      input,
    }: {
      marker: POICategory
      input: PlaceMarkerUpdateInput
    }) => {
      if (!user) throw new PlaceError('saveError')
      return updatePlaceMarker(user.id, marker, input)
    },
    onSuccess: () => {
      if (user) invalidatePlaceMarkerQueries(queryClient, user.id)
    },
  })
}

export function useDeletePlaceMarker() {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (marker: POICategory) => {
      if (!user) throw new PlaceError('deleteError')
      return deletePlaceMarker(user.id, marker)
    },
    onSuccess: () => {
      if (user) invalidatePlaceMarkerQueries(queryClient, user.id)
    },
  })
}
