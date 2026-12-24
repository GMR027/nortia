import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  offlineStaleTime,
  shouldPersistQuery,
} from '../../lib/queryClient'
import {
  deleteQueuedPhoto,
  listQueuedPhotos,
  localQueuedPhotos,
  pendingQueuedPhotos,
  putQueuedPhoto,
  updateQueuedPhoto,
  type QueuedPhoto,
} from '../places/photoQueue'
import {
  deleteLocalTrack,
  deleteTrackDraft,
  getTrackDraft,
  listLocalTracks,
  putLocalTrack,
  putTrackDraft,
} from '../tracks/queue'
import type { LocalTrack } from '../tracks/types'

const USER = `user-${Date.now()}-${Math.random()}`

function photo(overrides: Partial<QueuedPhoto> = {}): QueuedPhoto {
  return {
    id: `photo-${Math.random()}`,
    userId: USER,
    placeId: 'place-1',
    blob: new Blob(['foto'], { type: 'image/jpeg' }),
    fileName: 'foto.jpg',
    mimeType: 'image/jpeg',
    sizeBytes: 4,
    localOnly: false,
    status: 'pending',
    error: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  }
}

function track(overrides: Partial<LocalTrack> = {}): LocalTrack {
  return {
    id: `track-${Math.random()}`,
    userId: USER,
    name: 'Paseo',
    mode: 'walk',
    startedAt: new Date().toISOString(),
    endedAt: new Date().toISOString(),
    distanceM: 120,
    ascentM: 3,
    durationS: 60,
    points: [
      [-110.3, 24.1],
      [-110.31, 24.11],
    ],
    elevationProfile: [
      { lng: -110.3, lat: 24.1, ele: 10, d: 0 },
      { lng: -110.31, lat: 24.11, ele: 13, d: 120 },
    ],
    waypoints: [],
    status: 'pending',
    error: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('cola de fotos offline', () => {
  it('guarda, lista y actualiza fotos por usuario', async () => {
    const first = photo({ id: 'p1' })
    const second = photo({ id: 'p2', localOnly: true, status: 'local' })
    await putQueuedPhoto(first)
    await putQueuedPhoto(second)

    const photos = await listQueuedPhotos(USER)
    expect(photos.map((item) => item.id).sort()).toEqual(['p1', 'p2'])
    expect(pendingQueuedPhotos(photos).map((item) => item.id)).toEqual(['p1'])
    expect(localQueuedPhotos(photos).map((item) => item.id)).toEqual(['p2'])

    const updated = await updateQueuedPhoto(USER, 'p1', {
      localOnly: true,
      status: 'local',
    })
    expect(updated?.localOnly).toBe(true)

    await deleteQueuedPhoto(USER, 'p1')
    expect((await listQueuedPhotos(USER)).map((item) => item.id)).toEqual(['p2'])
  })

  it('no mezcla fotos de otros usuarios', async () => {
    await putQueuedPhoto(photo({ id: 'other', userId: 'otro' }))
    await putQueuedPhoto(photo({ id: 'mine' }))

    const photos = await listQueuedPhotos(USER)
    expect(photos.every((item) => item.userId === USER)).toBe(true)
    expect(photos.some((item) => item.id === 'mine')).toBe(true)
    expect(photos.some((item) => item.id === 'other')).toBe(false)
  })
})

describe('cola de tracks offline', () => {
  it('guarda y borra recorridos locales', async () => {
    const first = track({ id: 't1' })
    const second = track({ id: 't2' })
    await putLocalTrack(first)
    await putLocalTrack(second)

    expect((await listLocalTracks(USER)).map((item) => item.id).sort()).toEqual([
      't1',
      't2',
    ])

    await deleteLocalTrack(USER, 't1')
    expect((await listLocalTracks(USER)).map((item) => item.id)).toEqual(['t2'])
  })
})

describe('borrador de recorrido', () => {
  it('convive con la cola de recorridos', async () => {
    await putLocalTrack(track({ id: 'queued' }))
    expect(await getTrackDraft(USER)).toBeNull()

    const { points, elevationProfile, waypoints } = track()
    await putTrackDraft({
      userId: USER,
      name: 'A medias',
      mode: 'walk',
      points,
      elevationProfile,
      waypoints,
      updatedAt: new Date().toISOString(),
    } as Parameters<typeof putTrackDraft>[0])

    expect((await getTrackDraft(USER))?.name).toBe('A medias')
    expect(
      (await listLocalTracks(USER)).some((item) => item.id === 'queued'),
    ).toBe(true)

    await deleteTrackDraft(USER)
    expect(await getTrackDraft(USER)).toBeNull()
  })
})

describe('persistencia de consultas', () => {
  it('solo persiste consultas exitosas de la lista blanca', () => {
    expect(
      shouldPersistQuery({
        queryKey: ['saved-places', 'user'],
        state: { status: 'success' },
      }),
    ).toBe(true)
    expect(
      shouldPersistQuery({
        queryKey: ['pois', 'user'],
        state: { status: 'success' },
      }),
    ).toBe(false)
    expect(
      shouldPersistQuery({
        queryKey: ['saved-places', 'user'],
        state: { status: 'pending' },
      }),
    ).toBe(false)
  })

  it('usa staleTime infinito sin conexión', () => {
    vi.stubGlobal('navigator', { onLine: false })
    expect(offlineStaleTime(30_000)).toBe(Number.POSITIVE_INFINITY)

    vi.stubGlobal('navigator', { onLine: true })
    expect(offlineStaleTime(30_000)).toBe(30_000)
  })
})
