import { useQuery } from '@tanstack/react-query'
import { offlineStaleTime } from '../../lib/queryClient'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../auth/AuthContext'
import type { LocalTrack, ServerTrack, TrackMode } from './types'

export const TRACKS_QUERY_KEY = 'tracks'

function trackPath(points: Array<[number, number]>): string {
  return `SRID=4326;LINESTRING(${points
    .map(([lng, lat]) => `${lng.toFixed(6)} ${lat.toFixed(6)}`)
    .join(',')})`
}

export async function fetchTracks(): Promise<ServerTrack[]> {
  const { data, error } = await supabase
    .from('tracks')
    .select(
      'id,name,mode,started_at,ended_at,distance_m,duration_s,created_at',
    )
    .order('started_at', { ascending: false })

  if (error) throw error
  return (data ?? []) as ServerTrack[]
}

export async function insertTrack(
  userId: string,
  track: LocalTrack,
): Promise<void> {
  const { error } = await supabase.from('tracks').upsert(
    {
      id: track.id,
      user_id: userId,
      name: track.name,
      mode: track.mode,
      started_at: track.startedAt,
      ended_at: track.endedAt,
      distance_m: track.distanceM,
      duration_s: track.durationS,
      path: trackPath(track.points),
    },
    { onConflict: 'id' },
  )

  if (error) throw error
}

export async function deleteServerTrack(trackId: string): Promise<void> {
  const { error } = await supabase.from('tracks').delete().eq('id', trackId)
  if (error) throw error
}

export function useTracks() {
  const { user, isVerified } = useAuth()

  return useQuery({
    queryKey: [TRACKS_QUERY_KEY, user?.id],
    queryFn: fetchTracks,
    enabled: Boolean(user) && isVerified,
    staleTime: offlineStaleTime(0),
  })
}

export const TRACK_MODES: TrackMode[] = [
  'walk',
  'bike',
  'car',
  'truck',
  'ebike',
]
