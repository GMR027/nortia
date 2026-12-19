import { Sha256 } from './sha256'
import {
  readInstalledRoutePacks,
  removeInstalledRoutePack,
  upsertInstalledRoutePack,
} from './localIndex'
import {
  ROUTE_PACKS_OPFS_DIR,
  resolveRoutePackUrl,
  routePackFileName,
  type InstalledRoutePack,
  type RoutePackCatalogEntry,
} from './types'

export type RoutePackDownloadErrorCode =
  | 'unsupported'
  | 'quota'
  | 'network'
  | 'http'
  | 'incomplete'
  | 'size'
  | 'checksum'
  | 'storage'
  | 'aborted'

export class RoutePackDownloadError extends Error {
  code: RoutePackDownloadErrorCode
  status?: number

  constructor(
    code: RoutePackDownloadErrorCode,
    message?: string,
    options: { status?: number; cause?: unknown } = {},
  ) {
    super(message ?? code, { cause: options.cause })
    this.name = 'RoutePackDownloadError'
    this.code = code
    this.status = options.status
  }
}

export type RoutePackDownloadProgress = {
  receivedBytes: number
  totalBytes: number
  percent: number
}

type DownloadOptions = {
  signal?: AbortSignal
  onProgress?: (progress: RoutePackDownloadProgress) => void
}

const MB = 1024 * 1024

async function openPackDir(
  create: boolean,
): Promise<FileSystemDirectoryHandle> {
  if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) {
    throw new RoutePackDownloadError('unsupported')
  }
  const root = await navigator.storage.getDirectory()
  return root.getDirectoryHandle(ROUTE_PACKS_OPFS_DIR, { create })
}

export async function hasInstalledRoutePackFile(
  pack: { id: string; version: string },
): Promise<boolean> {
  try {
    const dir = await openPackDir(false)
    await dir.getFileHandle(routePackFileName(pack), { create: false })
    return true
  } catch {
    return false
  }
}

export async function downloadRoutePackArchive(
  entry: RoutePackCatalogEntry,
  options: DownloadOptions = {},
): Promise<InstalledRoutePack> {
  const web = entry.web
  if (!web) {
    throw new RoutePackDownloadError('unsupported')
  }
  if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) {
    throw new RoutePackDownloadError('unsupported')
  }

  const estimate = await navigator.storage.estimate?.().catch(() => null)
  if (
    estimate?.quota !== undefined &&
    estimate?.usage !== undefined &&
    estimate.quota > 0
  ) {
    const free = estimate.quota - estimate.usage
    if (free < web.tilesSizeBytes * 1.15) {
      throw new RoutePackDownloadError('quota')
    }
  }
  if (navigator.storage.persist) {
    await navigator.storage.persist().catch(() => false)
  }

  let writable: FileSystemWritableFileStream | null = null
  let response: Response

  try {
    response = await fetch(resolveRoutePackUrl(web.tilesUrl), {
      signal: options.signal,
      credentials: 'omit',
    })
  } catch (error) {
    if (options.signal?.aborted) {
      throw new RoutePackDownloadError('aborted', 'aborted', { cause: error })
    }
    throw new RoutePackDownloadError('network', 'network', { cause: error })
  }

  if (!response.ok) {
    throw new RoutePackDownloadError('http', `HTTP ${response.status}`, {
      status: response.status,
    })
  }
  if (!response.body) {
    throw new RoutePackDownloadError('incomplete')
  }

  const dir = await openPackDir(true)
  const fileName = routePackFileName(entry)
  const fileHandle = await dir.getFileHandle(fileName, { create: true })

  try {
    writable = await fileHandle.createWritable()
    const hash = new Sha256()
    const reader = response.body.getReader()
    const total = web.tilesSizeBytes
    let received = 0
    let lastProgressAt = 0

    while (true) {
      if (options.signal?.aborted) {
        throw new RoutePackDownloadError('aborted')
      }
      const chunk = await reader.read()
      if (chunk.done) break
      const value = chunk.value
      if (!value || value.byteLength === 0) continue
      received += value.byteLength
      if (received > total) {
        throw new RoutePackDownloadError('size')
      }
      hash.update(value)
      await writable.write(value)

      const now =
        typeof performance !== 'undefined' ? performance.now() : Date.now()
      if (now - lastProgressAt >= 150) {
        lastProgressAt = now
        options.onProgress?.({
          receivedBytes: received,
          totalBytes: total,
          percent: Math.round((received * 100) / Math.max(1, total)),
        })
      }
    }

    await writable.close()
    writable = null

    if (received !== total) {
      throw new RoutePackDownloadError('incomplete')
    }
    const digest = hash.digestHex()
    if (digest.toLowerCase() !== web.tilesSha256.toLowerCase()) {
      throw new RoutePackDownloadError('checksum')
    }

    const previous = readInstalledRoutePacks().find(
      (item) => item.id === entry.id && item.version !== entry.version,
    )
    const installed: InstalledRoutePack = {
      id: entry.id,
      slug: entry.slug,
      nameEs: entry.nameEs,
      nameEn: entry.nameEn,
      country: entry.country,
      version: entry.version,
      bbox: entry.bbox,
      web,
      installedAt: Date.now(),
    }
    if (previous) {
      await removeRoutePackFile(previous).catch(() => undefined)
    }
    upsertInstalledRoutePack(installed)
    return installed
  } catch (error) {
    if (writable) {
      await writable.abort().catch(() => undefined)
    }
    await removeRoutePackFile(entry).catch(() => undefined)
    if (error instanceof RoutePackDownloadError) throw error
    if (options.signal?.aborted) {
      throw new RoutePackDownloadError('aborted', 'aborted', { cause: error })
    }
    if (error instanceof TypeError) {
      throw new RoutePackDownloadError('network', 'network', { cause: error })
    }
    throw new RoutePackDownloadError('storage', 'storage', { cause: error })
  }
}

async function removeRoutePackFile(pack: {
  id: string
  version: string
}): Promise<void> {
  const dir = await openPackDir(false)
  await dir
    .removeEntry(routePackFileName(pack))
    .catch(() => undefined)
}

export async function deleteRoutePackArchive(
  pack: InstalledRoutePack,
): Promise<void> {
  await removeRoutePackFile(pack).catch(() => undefined)
  removeInstalledRoutePack(pack.id)
}

export async function routePackStorageEstimate(): Promise<{
  usage: number
  quota: number
} | null> {
  if (typeof navigator === 'undefined' || !navigator.storage?.estimate) {
    return null
  }
  try {
    const estimate = await navigator.storage.estimate()
    return {
      usage: estimate.usage ?? 0,
      quota: estimate.quota ?? 0,
    }
  } catch {
    return null
  }
}

export function formatRoutePackBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB'
  if (bytes >= 1024 * MB) return `${(bytes / (1024 * MB)).toFixed(2)} GB`
  if (bytes >= MB) return `${(bytes / MB).toFixed(1)} MB`
  return `${Math.round(bytes / 1024)} KB`
}
