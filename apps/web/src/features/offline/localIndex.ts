import { OFFLINE_INDEX_KEY } from './constants'
import type { OfflineLocalEntry } from './types'

type Listener = () => void

let cached: OfflineLocalEntry[] | null = null
const listeners = new Set<Listener>()

function isEntry(value: unknown): value is OfflineLocalEntry {
  if (!value || typeof value !== 'object') return false
  const entry = value as Partial<OfflineLocalEntry>
  return (
    typeof entry.userId === 'string' &&
    typeof entry.regionId === 'string' &&
    typeof entry.cacheName === 'string' &&
    typeof entry.version === 'string' &&
    typeof entry.status === 'string' &&
    typeof entry.progress === 'number' &&
    typeof entry.downloadedBytes === 'number'
  )
}

function load(): OfflineLocalEntry[] {
  if (typeof window === 'undefined') return []

  try {
    const raw = window.localStorage.getItem(OFFLINE_INDEX_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) ? parsed.filter(isEntry) : []
  } catch {
    return []
  }
}

function notify() {
  for (const listener of listeners) listener()
}

function persist(entries: OfflineLocalEntry[]) {
  cached = entries

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(OFFLINE_INDEX_KEY, JSON.stringify(entries))
    } catch {
      // Si el navegador no deja escribir, la descarga seguirá en memoria.
    }
  }

  notify()
}

export function readOfflineIndex(): OfflineLocalEntry[] {
  if (!cached) cached = load()
  return cached
}

export function subscribeOfflineIndex(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function offlineEntriesForUser(userId: string): OfflineLocalEntry[] {
  return readOfflineIndex().filter((entry) => entry.userId === userId)
}

export function readyOfflineEntriesForUser(
  userId: string,
): OfflineLocalEntry[] {
  return offlineEntriesForUser(userId).filter(
    (entry) => entry.status === 'ready',
  )
}

export function upsertOfflineEntry(entry: OfflineLocalEntry): void {
  const entries = readOfflineIndex()
  const index = entries.findIndex(
    (item) =>
      item.userId === entry.userId && item.regionId === entry.regionId,
  )
  const next = [...entries]

  if (index >= 0) {
    next[index] = entry
  } else {
    next.push(entry)
  }

  persist(next)
}

export function removeOfflineEntry(
  userId: string,
  regionId: string,
): OfflineLocalEntry | null {
  const entries = readOfflineIndex()
  const found = entries.find(
    (entry) => entry.userId === userId && entry.regionId === regionId,
  )
  if (!found) return null

  persist(
    entries.filter(
      (entry) => !(entry.userId === userId && entry.regionId === regionId),
    ),
  )
  return found
}

export function clearOfflineIndexForUser(userId: string): void {
  persist(readOfflineIndex().filter((entry) => entry.userId !== userId))
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== OFFLINE_INDEX_KEY) return
    cached = null
    notify()
  })
}
