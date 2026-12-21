import { useQuery } from '@tanstack/react-query'
import { offlineStaleTime } from '../../lib/queryClient'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../auth/AuthContext'
import { trackEwkt } from './trackGeometry'
import type { LocalTrack, ServerTrack, TrackMode } from './types'

export const TRACKS_QUERY_KEY = 'tracks'

function trackPath(points: Array<[number, number]>): string {
  return trackEwkt(points)
}

export async function fetchTracks(): Promise<ServerTrack[]> {
  const { data, error } = await supabase
    .from('tracks')
    .select(
      'id,name,mode,started_at,ended_at,distance_m,ascent_m,duration_s,elevation_profile,waypoints,created_at',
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
      ascent_m: track.ascentM,
      duration_s: track.durationS,
      elevation_profile: track.elevationProfile,
      waypoints: track.waypoints ?? [],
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
