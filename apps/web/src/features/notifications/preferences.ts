import {
  NOTIFICATION_CATEGORIES,
  type NotificationCategory,
  type NotificationPreferences,
  type NotificationRow,
} from './types'
import { categoryPreferenceKey } from './api'

export function defaultNotificationPreferences(
  userId: string,
): NotificationPreferences {
  return {
    user_id: userId,
    push_enabled: true,
    email_enabled: false,
    notify_system: true,
    notify_traffic: true,
    notify_updates: true,
    notify_social: true,
    notify_promotions: true,
    quiet_hours_enabled: false,
    quiet_hours_timezone: 'UTC',
    quiet_hours_start: null,
    quiet_hours_end: null,
  }
}

export function categoryEnabled(
  preferences: NotificationPreferences | null | undefined,
  category: NotificationCategory,
): boolean {
  if (!preferences) return true
  return Boolean(preferences[categoryPreferenceKey(category)])
}

export function enabledCategories(
  preferences: NotificationPreferences | null | undefined,
): NotificationCategory[] {
  return NOTIFICATION_CATEGORIES.filter((category) =>
    categoryEnabled(preferences, category),
  )
}

export function isNotificationVisible(
  notification: NotificationRow,
  preferences: NotificationPreferences | null | undefined,
  now: Date = new Date(),
): boolean {
  if (new Date(notification.expires_at).getTime() <= now.getTime()) return false
  return categoryEnabled(preferences, notification.category)
}

export function visibleNotifications(
  notifications: NotificationRow[],
  preferences: NotificationPreferences | null | undefined,
  now: Date = new Date(),
): NotificationRow[] {
  return notifications.filter((notification) =>
    isNotificationVisible(notification, preferences, now),
  )
}

export function unreadCount(
  notifications: NotificationRow[],
  preferences: NotificationPreferences | null | undefined,
  now: Date = new Date(),
): number {
  return visibleNotifications(notifications, preferences, now).filter(
    (notification) => notification.read_at === null,
  ).length
}

export function parseTimeToMinutes(value: string | null): number | null {
  if (!value) return null
  const match = /^(\d{2}):(\d{2})/.exec(value)
  if (!match) return null
  const hours = Number(match[1]) % 24
  const minutes = Number(match[2])
  if (minutes > 59) return null
  return hours * 60 + minutes
}

function localMinutes(timezone: string, at: Date): number | null {
  try {
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
    const parts = formatter.formatToParts(at)
    const hour = Number(parts.find((part) => part.type === 'hour')?.value ?? '0')
    const minute = Number(
      parts.find((part) => part.type === 'minute')?.value ?? '0',
    )
    return (hour % 24) * 60 + minute
  } catch {
    return null
  }
}

export function isWithinQuietHours(
  start: string | null,
  end: string | null,
  timezone: string,
  at: Date = new Date(),
): boolean {
  const startMinutes = parseTimeToMinutes(start)
  const endMinutes = parseTimeToMinutes(end)
  const current = localMinutes(timezone || 'UTC', at)

  if (startMinutes === null || endMinutes === null || current === null) {
    return false
  }

  if (startMinutes === endMinutes) return true
  if (startMinutes < endMinutes) {
    return current >= startMinutes && current < endMinutes
  }
  return current >= startMinutes || current < endMinutes
}

export function quietHoursActive(
  preferences: NotificationPreferences | null | undefined,
  at: Date = new Date(),
): boolean {
  if (!preferences?.quiet_hours_enabled) return false
  return isWithinQuietHours(
    preferences.quiet_hours_start,
    preferences.quiet_hours_end,
    preferences.quiet_hours_timezone,
    at,
  )
}
