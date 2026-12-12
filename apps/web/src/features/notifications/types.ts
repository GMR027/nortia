export const NOTIFICATION_CATEGORIES = [
  'system',
  'traffic',
  'updates',
  'social',
  'promotions',
] as const

export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number]

export type NotificationRow = {
  id: string
  user_id: string
  type: string
  category: NotificationCategory
  title_es: string
  title_en: string
  body_es: string
  body_en: string
  data: Record<string, unknown>
  link_url: string | null
  read_at: string | null
  created_at: string
  expires_at: string
}

export type NotificationPreferences = {
  user_id: string
  push_enabled: boolean
  email_enabled: boolean
  notify_system: boolean
  notify_traffic: boolean
  notify_updates: boolean
  notify_social: boolean
  notify_promotions: boolean
  quiet_hours_enabled: boolean
  quiet_hours_timezone: string
  quiet_hours_start: string | null
  quiet_hours_end: string | null
}

export const NOTIFICATION_PREFERENCE_QUERY_KEY = 'notification-preferences'
export const NOTIFICATION_QUERY_KEY = 'notifications'

export function localizedTitle(
  notification: NotificationRow,
  locale: string,
): string {
  return locale === 'en' ? notification.title_en : notification.title_es
}

export function localizedBody(
  notification: NotificationRow,
  locale: string,
): string {
  return locale === 'en' ? notification.body_en : notification.body_es
}
