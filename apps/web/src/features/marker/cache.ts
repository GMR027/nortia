import { del, get, set } from 'idb-keyval'
import {
  DEFAULT_MARKER_SETTINGS,
  parseMarkerSettings,
  type MarkerSettings,
} from './types'

const SETTINGS_PREFIX = 'nortia.marker.settings.'
const BLOB_PREFIX = 'nortia.marker.blob.'

export function markerSettingsStorageKey(userId: string): string {
  return `${SETTINGS_PREFIX}${userId}`
}

function markerBlobKey(userId: string, path: string): string {
  return `${BLOB_PREFIX}${userId}:${path}`
}

export function readCachedMarkerSettings(userId: string): MarkerSettings {
  if (typeof window === 'undefined') return DEFAULT_MARKER_SETTINGS

  try {
    const raw = window.localStorage.getItem(markerSettingsStorageKey(userId))
    if (!raw) return DEFAULT_MARKER_SETTINGS
    return parseMarkerSettings(JSON.parse(raw))
  } catch {
    return DEFAULT_MARKER_SETTINGS
  }
}

export function writeCachedMarkerSettings(
  userId: string,
  settings: MarkerSettings,
): void {
  if (typeof window === 'undefined') return

  try {
    window.localStorage.setItem(
      markerSettingsStorageKey(userId),
      JSON.stringify(settings),
    )
  } catch {
    // Si el navegador bloquea el almacenamiento, seguimos en memoria.
  }
}

export async function cacheMarkerBlob(
  userId: string,
  path: string,
  blob: Blob,
): Promise<void> {
  try {
    await set(markerBlobKey(userId, path), blob)
  } catch {
    // IndexedDB puede estar bloqueada por el navegador.
  }
}

export async function readMarkerBlob(
  userId: string,
  path: string,
): Promise<Blob | null> {
  try {
    const value = await get<Blob>(markerBlobKey(userId, path))
    return value instanceof Blob ? value : null
  } catch {
    return null
  }
}

export async function deleteMarkerBlob(
  userId: string,
  path: string,
): Promise<void> {
  try {
    await del(markerBlobKey(userId, path))
  } catch {
    // Nada que limpiar.
  }
}
