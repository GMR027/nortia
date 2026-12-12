import { createStore, del, entries, get, set } from 'idb-keyval'
import type { PendingPhoto } from './types'

export type QueuedPhotoStatus = 'pending' | 'uploading' | 'failed' | 'local'

export type QueuedPhoto = PendingPhoto & {
  userId: string
  placeId: string
  localOnly: boolean
  status: QueuedPhotoStatus
  error: string | null
  createdAt: string
  updatedAt: string
}

const store = createStore('nortia-offline-photos', 'photo-queue')

function key(userId: string, photoId: string): string {
  return `photo:${userId}:${photoId}`
}

function notify() {
  for (const listener of listeners) listener()
}

const listeners = new Set<() => void>()

export function subscribePhotoQueue(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export async function putQueuedPhoto(photo: QueuedPhoto): Promise<void> {
  await set(key(photo.userId, photo.id), photo, store)
  notify()
}

export async function getQueuedPhoto(
  userId: string,
  photoId: string,
): Promise<QueuedPhoto | null> {
  return (await get<QueuedPhoto>(key(userId, photoId), store)) ?? null
}

export async function listQueuedPhotos(
  userId: string,
): Promise<QueuedPhoto[]> {
  const all = await entries<string, QueuedPhoto>(store)
  return all
    .map(([, value]) => value)
    .filter((value) => value?.userId === userId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

export async function listQueuedPhotosForPlace(
  userId: string,
  placeId: string,
): Promise<QueuedPhoto[]> {
  return (await listQueuedPhotos(userId)).filter(
    (photo) => photo.placeId === placeId,
  )
}

export async function getQueuedPhotosByIds(
  userId: string,
  ids: string[],
): Promise<QueuedPhoto[]> {
  const found: QueuedPhoto[] = []
  for (const id of ids) {
    const photo = await getQueuedPhoto(userId, id)
    if (photo) found.push(photo)
  }
  return found
}

export async function updateQueuedPhoto(
  userId: string,
  photoId: string,
  patch: Partial<QueuedPhoto>,
): Promise<QueuedPhoto | null> {
  const current = await getQueuedPhoto(userId, photoId)
  if (!current) return null

  const next: QueuedPhoto = {
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  }
  await set(key(userId, photoId), next, store)
  notify()
  return next
}

export async function deleteQueuedPhoto(
  userId: string,
  photoId: string,
): Promise<void> {
  await del(key(userId, photoId), store)
  notify()
}

export async function deleteQueuedPhotosForPlace(
  userId: string,
  placeId: string,
): Promise<void> {
  const photos = await listQueuedPhotosForPlace(userId, placeId)
  await Promise.all(
    photos.map((photo) => del(key(userId, photo.id), store)),
  )
  if (photos.length) notify()
}

export async function deleteQueuedPhotosForUser(
  userId: string,
): Promise<void> {
  const photos = await listQueuedPhotos(userId)
  await Promise.all(
    photos.map((photo) => del(key(userId, photo.id), store)),
  )
  if (photos.length) notify()
}

export function pendingQueuedPhotos(photos: QueuedPhoto[]): QueuedPhoto[] {
  return photos.filter((photo) => !photo.localOnly)
}

export function localQueuedPhotos(photos: QueuedPhoto[]): QueuedPhoto[] {
  return photos.filter((photo) => photo.localOnly)
}
