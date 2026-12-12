import { clear, createStore, del, get, set } from 'idb-keyval'

const store = createStore('nortia-offline-photo-cache', 'place-photo-cache')

function key(path: string): string {
  return `place-photo:${path}`
}

export async function readPlacePhotoBlob(path: string): Promise<Blob | null> {
  try {
    const value = await get<Blob>(key(path), store)
    return value instanceof Blob ? value : null
  } catch {
    return null
  }
}

export async function cachePlacePhotoBlob(
  path: string,
  url: string,
): Promise<Blob | null> {
  try {
    const response = await fetch(url)
    if (!response.ok) return null
    const blob = await response.blob()
    await set(key(path), blob, store)
    return blob
  } catch {
    return null
  }
}

export async function deletePlacePhotoBlob(path: string): Promise<void> {
  try {
    await del(key(path), store)
  } catch {
    // La caché local no es imprescindible.
  }
}

export async function clearPlacePhotoCache(): Promise<void> {
  try {
    await clear(store)
  } catch {
    // La caché local no es imprescindible.
  }
}
