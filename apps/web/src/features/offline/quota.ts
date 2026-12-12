import type { PerformanceProfile } from '../performance/profile'
import { MAX_REGION_BYTES, quotaBytesForProfile } from './constants'
import type { OfflineLocalEntry, OfflineRegionRow } from './types'

export type DownloadCheck =
  | { allowed: true; estimate: number; quota: number; used: number }
  | {
      allowed: false
      reason: 'regionTooLarge' | 'quotaExceeded'
      estimate: number
      quota: number
      used: number
    }

export function usedOfflineBytes(
  entries: OfflineLocalEntry[],
  userId: string,
): number {
  return entries
    .filter(
      (entry) =>
        entry.userId === userId &&
        (entry.status === 'ready' || entry.status === 'downloading'),
    )
    .reduce(
      (total, entry) =>
        total +
        Math.max(
          0,
          entry.status === 'ready'
            ? entry.downloadedBytes || entry.sizeBytes
            : entry.downloadedBytes,
        ),
      0,
    )
}

export function checkDownload(
  region: Pick<OfflineRegionRow, 'size_bytes'>,
  profile: PerformanceProfile,
  used: number,
): DownloadCheck {
  const quota = quotaBytesForProfile(profile)
  const estimate = Math.max(1, region.size_bytes)

  if (estimate > MAX_REGION_BYTES) {
    return {
      allowed: false,
      reason: 'regionTooLarge',
      estimate,
      quota,
      used,
    }
  }

  if (used + estimate > quota) {
    return {
      allowed: false,
      reason: 'quotaExceeded',
      estimate,
      quota,
      used,
    }
  }

  return { allowed: true, estimate, quota, used }
}

export function remainingOfflineBytes(
  profile: PerformanceProfile,
  used: number,
): number {
  return Math.max(0, quotaBytesForProfile(profile) - used)
}
