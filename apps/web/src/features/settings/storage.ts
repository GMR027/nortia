import { supabase } from '../../lib/supabase'

export const MB = 1024 * 1024
export const FALLBACK_FREE_QUOTA_MB = 500
export const FALLBACK_PREMIUM_QUOTA_MB = 2048

export type StorageQuotas = {
  freeBytes: number
  premiumBytes: number
}

export type StorageUsage = {
  photosBytes: number
  offlineBytes: number
  totalBytes: number
  quotaBytes: number
  remainingBytes: number
  percent: number
}

/**
 * Convierte el valor jsonb de global_settings en una cuota válida.
 * En simple: si la base trae un número o un texto numérico, lo usamos.
 */
export function parseQuotaMb(value: unknown): number | null {
  const parsed =
    typeof value === 'number'
      ? value
      : typeof value === 'string'
        ? Number.parseFloat(value)
        : Number.NaN

  if (!Number.isFinite(parsed) || parsed <= 0) return null
  return parsed
}

export function buildStorageUsage(
  photosBytes: number,
  offlineBytes: number,
  quotaBytes: number,
): StorageUsage {
  const photos = Math.max(
    0,
    Math.round(Number.isFinite(photosBytes) ? photosBytes : 0),
  )
  const offline = Math.max(
    0,
    Math.round(Number.isFinite(offlineBytes) ? offlineBytes : 0),
  )
  const quota = Math.max(
    1,
    Math.round(Number.isFinite(quotaBytes) ? quotaBytes : 0),
  )
  const total = photos + offline

  return {
    photosBytes: photos,
    offlineBytes: offline,
    totalBytes: total,
    quotaBytes: quota,
    remainingBytes: Math.max(0, quota - total),
    percent: Math.min(100, (total / quota) * 100),
  }
}

export async function fetchStorageUsage(
  userId: string,
): Promise<{
  photosBytes: number
  offlineBytes: number
  photosCount: number
  offlineCount: number
}> {
  const [photosResult, downloadsResult] = await Promise.all([
    supabase.from('photos').select('size_bytes').eq('user_id', userId),
    supabase
      .from('offline_downloads')
      .select('downloaded_bytes')
      .eq('user_id', userId),
  ])

  if (photosResult.error) throw photosResult.error
  if (downloadsResult.error) throw downloadsResult.error

  const photosBytes = (photosResult.data ?? []).reduce(
    (total, row) => total + Math.max(0, Number(row.size_bytes) || 0),
    0,
  )
  const offlineBytes = (downloadsResult.data ?? []).reduce(
    (total, row) => total + Math.max(0, Number(row.downloaded_bytes) || 0),
    0,
  )

  return {
    photosBytes,
    offlineBytes,
    photosCount: photosResult.data?.length ?? 0,
    offlineCount: downloadsResult.data?.length ?? 0,
  }
}

export async function fetchStorageQuotas(): Promise<StorageQuotas> {
  const { data, error } = await supabase
    .from('global_settings')
    .select('key,value')
    .in('key', ['storage_quota_free_mb', 'storage_quota_premium_mb'])

  if (error) throw error

  const values = new Map(
    (data ?? []).map((row) => [row.key as string, row.value]),
  )
  const freeMb =
    parseQuotaMb(values.get('storage_quota_free_mb')) ??
    FALLBACK_FREE_QUOTA_MB
  const premiumMb =
    parseQuotaMb(values.get('storage_quota_premium_mb')) ??
    FALLBACK_PREMIUM_QUOTA_MB

  return {
    freeBytes: freeMb * MB,
    premiumBytes: premiumMb * MB,
  }
}
