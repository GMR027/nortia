import type { AnnouncementRead, NoticeRow, NoticeSeverity } from './types'

const SEVERITY_RANK: Record<NoticeSeverity, number> = {
  critical: 0,
  warning: 1,
  info: 2,
}

function time(value: string): number {
  const parsed = new Date(value).getTime()
  return Number.isNaN(parsed) ? 0 : parsed
}

export function severityRank(severity: NoticeSeverity): number {
  return SEVERITY_RANK[severity]
}

export function sortBySeverity(notices: NoticeRow[]): NoticeRow[] {
  return [...notices].sort((left, right) => {
    const rank = severityRank(left.severity) - severityRank(right.severity)
    if (rank !== 0) return rank
    return time(right.starts_at) - time(left.starts_at)
  })
}

export function dismissedNoticeIds(
  reads: AnnouncementRead[],
  localDismissed: Set<string>,
): Set<string> {
  const dismissed = new Set(localDismissed)
  for (const read of reads) {
    if (read.dismissed_at) dismissed.add(read.announcement_id)
  }
  return dismissed
}

export function pickBannerNotice(
  notices: NoticeRow[],
  reads: AnnouncementRead[],
  localDismissed: Set<string> = new Set(),
  now: Date = new Date(),
): NoticeRow | null {
  const dismissed = dismissedNoticeIds(reads, localDismissed)
  const visible = notices.filter((notice) => {
    if (dismissed.has(notice.id)) return false
    if (!notice.is_active) return false
    if (time(notice.starts_at) > now.getTime()) return false
    if (notice.ends_at && time(notice.ends_at) <= now.getTime()) return false
    return true
  })

  return sortBySeverity(visible)[0] ?? null
}
