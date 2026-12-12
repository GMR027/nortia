import { createStore, del, entries, get, set } from 'idb-keyval'
import { parseElevationProfile } from './trackGeometry'
import type { LocalTrack } from './types'

const store = createStore('nortia-offline-tracks', 'track-queue')

function key(userId: string, trackId: string): string {
  return `track:${userId}:${trackId}`
}

function normalizeTrack(track: LocalTrack): LocalTrack {
  return {
    ...track,
    ascentM: Number.isFinite(track.ascentM) ? track.ascentM : 0,
    elevationProfile: parseElevationProfile(track.elevationProfile),
  }
}

export async function putLocalTrack(track: LocalTrack): Promise<void> {
  await set(key(track.userId, track.id), normalizeTrack(track), store)
}

export async function getLocalTrack(
  userId: string,
  trackId: string,
): Promise<LocalTrack | null> {
  const track = await get<LocalTrack>(key(userId, trackId), store)
  return track ? normalizeTrack(track) : null
}

export async function listLocalTracks(userId: string): Promise<LocalTrack[]> {
  const all = await entries<string, LocalTrack>(store)
  return all
    .map(([, value]) => value)
    .filter((value) => value?.userId === userId)
    .map(normalizeTrack)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
}

export async function updateLocalTrack(
  userId: string,
  trackId: string,
  patch: Partial<LocalTrack>,
): Promise<LocalTrack | null> {
  const current = await getLocalTrack(userId, trackId)
  if (!current) return null

  const next: LocalTrack = normalizeTrack({
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  })
  await set(key(userId, trackId), next, store)
  return next
}

export async function deleteLocalTrack(
  userId: string,
  trackId: string,
): Promise<void> {
  await del(key(userId, trackId), store)
}

export async function deleteLocalTracksForUser(userId: string): Promise<void> {
  const tracks = await listLocalTracks(userId)
  await Promise.all(
    tracks.map((track) => del(key(userId, track.id), store)),
  )
}
