import { useEffect, useMemo, useState } from 'react'
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { offlineStaleTime } from '../../lib/queryClient'
import { useAuth } from '../auth/AuthContext'
import { supabase } from '../../lib/supabase'
import {
  cacheMarkerBlob,
  deleteMarkerBlob,
  readCachedMarkerSettings,
  readMarkerBlob,
  writeCachedMarkerSettings,
} from './cache'
import {
  DEFAULT_MARKER_SETTINGS,
  MARKER_ALLOWED_TYPES,
  MARKER_MAX_BYTES,
  markerHasCustomImage,
  markerIsImageAllowed,
  parseMarkerSettings,
  type MarkerSettings,
} from './types'

export const MARKER_SETTINGS_QUERY_KEY = 'marker-settings'
const SIGNED_URL_TTL_SECONDS = 60 * 60
const SETTINGS_STALE_MS = 50 * 60 * 1000

export class MarkerImageError extends Error {
  code: 'markerType' | 'markerTooLarge' | 'markerUploadError'

  constructor(code: MarkerImageError['code']) {
    super(code)
    this.name = 'MarkerImageError'
    this.code = code
  }
}

type MarkerSettingsQueryData = {
  settings: MarkerSettings
  customUrl: string | null
}

function onlineNow(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine
}

async function fetchMarkerSettings(
  userId: string,
): Promise<MarkerSettingsQueryData> {
  const { data, error } = await supabase
    .from('user_settings')
    .select(
      'marker_preset, marker_custom_path, marker_anchor, marker_scale, marker_rotation',
    )
    .eq('user_id', userId)
    .maybeSingle()

  if (error) throw error

  const settings = parseMarkerSettings({
    preset: data?.marker_preset,
    customPath: data?.marker_custom_path,
    anchor: data?.marker_anchor,
    scale: data?.marker_scale,
    rotation: data?.marker_rotation,
  })

  writeCachedMarkerSettings(userId, settings)

  let customUrl: string | null = null

  if (markerHasCustomImage(settings) && settings.customPath) {
    const { data: signed } = await supabase.storage
      .from('markers')
      .createSignedUrl(settings.customPath, SIGNED_URL_TTL_SECONDS)

    customUrl = signed?.signedUrl ?? null
  }

  return { settings, customUrl }
}

export function useMarkerSettings() {
  const { user, loading: authLoading } = useAuth()
  const [online, setOnline] = useState(onlineNow)
  const [offlineUrl, setOfflineUrl] = useState<string | null>(null)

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

  const query = useQuery({
    queryKey: [MARKER_SETTINGS_QUERY_KEY, user?.id],
    enabled: Boolean(user) && online && !authLoading,
    queryFn: () => fetchMarkerSettings(user!.id),
    staleTime: offlineStaleTime(0),
    gcTime: 60 * 60 * 1000,
    // La URL firmada vence a la hora; la renovamos un poco antes.
    refetchInterval: SETTINGS_STALE_MS,
  })

  const cached = useMemo(
    () => (user ? readCachedMarkerSettings(user.id) : DEFAULT_MARKER_SETTINGS),
    [user],
  )
  const settings = query.data?.settings ?? cached

  // El PNG se cachea para poder enseñarlo cuando no haya red.
  useEffect(() => {
    if (!user || !markerHasCustomImage(settings) || !settings.customPath) {
      setOfflineUrl(null)
      return
    }

    let active = true
    let objectUrl: string | null = null
    const path = settings.customPath

    if (online && query.data?.customUrl) {
      void fetch(query.data.customUrl)
        .then((response) => response.blob())
        .then((blob) => cacheMarkerBlob(user.id, path, blob))
        .catch(() => undefined)
      setOfflineUrl(null)
      return () => {
        active = false
      }
    }

    void readMarkerBlob(user.id, path).then((blob) => {
      if (!active || !blob) {
        if (active) setOfflineUrl(null)
        return
      }

      objectUrl = URL.createObjectURL(blob)
      setOfflineUrl(objectUrl)
    })

    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [
    online,
    query.data?.customUrl,
    settings.customPath,
    settings.preset,
    user,
  ])

  const imageUrl =
    markerHasCustomImage(settings)
      ? online
        ? query.data?.customUrl ?? offlineUrl
        : offlineUrl
      : null

  return {
    settings,
    imageUrl,
    customUrl: query.data?.customUrl ?? null,
    loading: authLoading || (online && query.isLoading && !query.data),
    error: query.error,
    online,
  }
}

export function useUpdateMarkerSettings() {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (settings: MarkerSettings) => {
      if (!user) throw new Error('notAuthenticated')

      const parsed = parseMarkerSettings(settings)
      const { error } = await supabase.from('user_settings').upsert(
        {
          user_id: user.id,
          marker_preset: parsed.preset,
          marker_custom_path: parsed.customPath,
          marker_anchor: parsed.anchor,
          marker_scale: parsed.scale,
          marker_rotation: parsed.rotation,
        },
        { onConflict: 'user_id' },
      )

      if (error) throw error
      return parsed
    },
    onSuccess: (settings) => {
      if (!user) return

      writeCachedMarkerSettings(user.id, settings)
      queryClient.setQueryData<MarkerSettingsQueryData>(
        [MARKER_SETTINGS_QUERY_KEY, user.id],
        (current) => ({
          settings,
          customUrl:
            current?.settings.customPath === settings.customPath
              ? current.customUrl
              : null,
        }),
      )
      void queryClient.invalidateQueries({
        queryKey: [MARKER_SETTINGS_QUERY_KEY, user.id],
      })
    },
  })
}

function extensionFor(type: string): 'png' | 'webp' {
  return type === 'image/webp' ? 'webp' : 'png'
}

/**
 * Sube el PNG/WebP privado del marcador y lo deja en la caché offline.
 * Valida el tipo y el límite de 512 KB antes de tocar Storage.
 */
export async function uploadMarkerImage(
  userId: string,
  file: File,
): Promise<{ path: string; blob: Blob }> {
  if (!markerIsImageAllowed(file.type)) {
    throw new MarkerImageError('markerType')
  }

  if (file.size > MARKER_MAX_BYTES) {
    throw new MarkerImageError('markerTooLarge')
  }

  const extension = extensionFor(file.type)
  const id =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`
  const path = `${userId}/${id}.${extension}`
  const { error } = await supabase.storage.from('markers').upload(path, file, {
    contentType: file.type as (typeof MARKER_ALLOWED_TYPES)[number],
    upsert: false,
  })

  if (error) {
    throw new MarkerImageError('markerUploadError')
  }

  await cacheMarkerBlob(userId, path, file)
  return { path, blob: file }
}

/** Borra un PNG anterior; si falla, no rompe el guardado. */
export async function removeMarkerImage(
  userId: string,
  path: string | null,
): Promise<void> {
  if (!path) return

  await deleteMarkerBlob(userId, path)
  await supabase.storage.from('markers').remove([path])
}
