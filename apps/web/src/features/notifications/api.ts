import { supabase } from '../../lib/supabase'
import type {
  NotificationCategory,
  NotificationPreferences,
  NotificationRow,
} from './types'

const NOTIFICATION_COLUMNS =
  'id,user_id,type,category,title_es,title_en,body_es,body_en,data,link_url,read_at,created_at,expires_at'

const PREFERENCE_COLUMNS =
  'user_id,push_enabled,email_enabled,notify_system,notify_traffic,notify_updates,notify_social,notify_promotions,quiet_hours_enabled,quiet_hours_timezone,quiet_hours_start,quiet_hours_end'

export async function fetchNotifications(
  userId: string,
): Promise<NotificationRow[]> {
  const { data, error } = await supabase
    .from('notifications')
    .select(NOTIFICATION_COLUMNS)
    .eq('user_id', userId)
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false })
    .limit(200)

  if (error) throw error
  return (data ?? []) as NotificationRow[]
}

export async function fetchNotificationPreferences(
  userId: string,
): Promise<NotificationPreferences> {
  const { data, error } = await supabase
    .from('notification_preferences')
    .select(PREFERENCE_COLUMNS)
    .eq('user_id', userId)
    .maybeSingle()

  if (error) throw error
  if (data) return data as NotificationPreferences

  const { data: created, error: createError } = await supabase
    .from('notification_preferences')
    .insert({ user_id: userId })
    .select(PREFERENCE_COLUMNS)
    .single()

  if (createError) throw createError
  return created as NotificationPreferences
}

export async function updateNotificationPreferences(
  userId: string,
  patch: Partial<
    Pick<
      NotificationPreferences,
      | 'push_enabled'
      | 'notify_system'
      | 'notify_traffic'
      | 'notify_updates'
      | 'notify_social'
      | 'notify_promotions'
      | 'quiet_hours_enabled'
      | 'quiet_hours_timezone'
      | 'quiet_hours_start'
      | 'quiet_hours_end'
    >
  >,
): Promise<NotificationPreferences> {
  const { data, error } = await supabase
    .from('notification_preferences')
    .update(patch)
    .eq('user_id', userId)
    .select(PREFERENCE_COLUMNS)
    .single()

  if (error) throw error
  return data as NotificationPreferences
}

export async function markNotificationRead(
  notificationId: string,
): Promise<string | null> {
  const readAt = new Date().toISOString()
  const { data, error } = await supabase
    .from('notifications')
    .update({ read_at: readAt })
    .eq('id', notificationId)
    .is('read_at', null)
    .select('id,read_at')
    .maybeSingle()

  if (error) throw error
  return data?.read_at ?? null
}

export async function markAllNotificationsRead(
  userId: string,
): Promise<string[]> {
  const readAt = new Date().toISOString()
  const { data, error } = await supabase
    .from('notifications')
    .update({ read_at: readAt })
    .eq('user_id', userId)
    .is('read_at', null)
    .select('id')

  if (error) throw error
  return (data ?? []).map((row) => row.id)
}

export async function registerPushSubscription(input: {
  endpoint: string
  p256dh: string
  auth: string
  userAgent: string | null
}): Promise<void> {
  const { error } = await supabase.rpc('register_push_subscription', {
    p_endpoint: input.endpoint,
    p_p256dh: input.p256dh,
    p_auth: input.auth,
    p_user_agent: input.userAgent,
  })

  if (error) throw error
}

export async function deletePushSubscription(
  endpoint: string,
): Promise<void> {
  const { error } = await supabase
    .from('push_subscriptions')
    .delete()
    .eq('endpoint', endpoint)

  if (error) throw error
}

export function categoryPreferenceKey(
  category: NotificationCategory,
): keyof NotificationPreferences {
  switch (category) {
    case 'system':
      return 'notify_system'
    case 'traffic':
      return 'notify_traffic'
    case 'updates':
      return 'notify_updates'
    case 'social':
      return 'notify_social'
    case 'promotions':
      return 'notify_promotions'
  }
}
