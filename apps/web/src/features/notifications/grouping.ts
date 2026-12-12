import type { NotificationRow } from './types'

export type NotificationGroupKey = 'today' | 'yesterday' | 'week' | 'earlier'

export type NotificationGroup = {
  key: NotificationGroupKey
  items: NotificationRow[]
}

const GROUP_ORDER: NotificationGroupKey[] = [
  'today',
  'yesterday',
  'week',
  'earlier',
]

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

export function groupNotifications(
  notifications: NotificationRow[],
  now: Date = new Date(),
): NotificationGroup[] {
  const today = startOfLocalDay(now)
  const yesterday = addDays(today, -1)
  const weekStart = addDays(today, -6)
  const buckets = new Map<NotificationGroupKey, NotificationRow[]>()

  for (const notification of notifications) {
    const created = new Date(notification.created_at)
    let key: NotificationGroupKey = 'earlier'

    if (!Number.isNaN(created.getTime())) {
      if (created >= today) key = 'today'
      else if (created >= yesterday) key = 'yesterday'
      else if (created >= weekStart) key = 'week'
    }

    const items = buckets.get(key) ?? []
    items.push(notification)
    buckets.set(key, items)
  }

  return GROUP_ORDER.flatMap((key) => {
    const items = buckets.get(key)
    if (!items || items.length === 0) return []
    items.sort(
      (left, right) =>
        new Date(right.created_at).getTime() -
        new Date(left.created_at).getTime(),
    )
    return [{ key, items }]
  })
}
