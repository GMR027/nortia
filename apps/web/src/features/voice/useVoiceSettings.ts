import { useCallback, useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { offlineStaleTime } from '../../lib/queryClient'
import { useAuth } from '../auth/AuthContext'
import { supabase } from '../../lib/supabase'
import {
  DEFAULT_VOICE_SETTINGS,
  parseVoiceSettings,
  type VoiceSettings,
} from './voiceSettings'

export const VOICE_SETTINGS_QUERY_KEY = 'voice-settings'
const STORAGE_KEY = 'nortia.voice.settings'

function storageKey(userId?: string): string {
  return userId ? `${STORAGE_KEY}.${userId}` : STORAGE_KEY
}

function readCachedSettings(userId?: string): VoiceSettings {
  if (typeof window === 'undefined') return DEFAULT_VOICE_SETTINGS

  try {
    const raw = window.localStorage.getItem(storageKey(userId))
    if (!raw) return DEFAULT_VOICE_SETTINGS
    return parseVoiceSettings(JSON.parse(raw))
  } catch {
    return DEFAULT_VOICE_SETTINGS
  }
}

function writeCachedSettings(userId: string | undefined, settings: VoiceSettings) {
  if (typeof window === 'undefined') return

  try {
    window.localStorage.setItem(storageKey(userId), JSON.stringify(settings))
  } catch {
    // Si el navegador bloquea el almacenamiento, seguimos en memoria.
  }
}

async function fetchVoiceSettings(userId: string): Promise<VoiceSettings> {
  const { data, error } = await supabase
    .from('user_settings')
    .select('voice_locale, voice_volume, voice_rate')
    .eq('user_id', userId)
    .maybeSingle()

  if (error) throw error

  const settings = parseVoiceSettings({
    locale: data?.voice_locale,
    volume: data?.voice_volume,
    rate: data?.voice_rate,
  })
  writeCachedSettings(userId, settings)
  return settings
}

export function useVoiceSettings() {
  const { user, loading: authLoading } = useAuth()
  const queryClient = useQueryClient()

  const query = useQuery({
    queryKey: [VOICE_SETTINGS_QUERY_KEY, user?.id],
    enabled: Boolean(user) && !authLoading,
    queryFn: () => fetchVoiceSettings(user!.id),
    staleTime: offlineStaleTime(0),
  })

  const fallback = useMemo(
    () => readCachedSettings(user?.id),
    [user?.id],
  )
  const settings = query.data ?? fallback

  const mutation = useMutation({
    mutationFn: async (next: VoiceSettings) => {
      if (!user) return next

      const { error } = await supabase.from('user_settings').upsert(
        {
          user_id: user.id,
          voice_locale: next.locale,
          voice_volume: next.volume,
          voice_rate: next.rate,
        },
        { onConflict: 'user_id' },
      )

      if (error) throw error
      return next
    },
    onSuccess: (saved) => {
      writeCachedSettings(user?.id, saved)
      queryClient.setQueryData([VOICE_SETTINGS_QUERY_KEY, user?.id], saved)
    },
  })

  const updateSettings = useCallback(
    async (next: VoiceSettings) => {
      const parsed = parseVoiceSettings(next)
      writeCachedSettings(user?.id, parsed)
      queryClient.setQueryData(
        [VOICE_SETTINGS_QUERY_KEY, user?.id],
        parsed,
      )

      if (!user) return true

      try {
        await mutation.mutateAsync(parsed)
        return true
      } catch {
        return false
      }
    },
    [mutation, queryClient, user],
  )

  return {
    settings,
    ready: !authLoading && (!user || !query.isLoading),
    loading: authLoading || query.isLoading,
    updateSettings,
    saving: mutation.isPending,
    error: query.error,
  }
}
