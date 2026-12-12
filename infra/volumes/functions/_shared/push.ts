import webpush from 'web-push'
import type { SupabaseClient } from '@supabase/supabase-js'
import { requireEnv } from './http.ts'

export type NotificationForPush = {
  id: string
  user_id: string
  category: string
  title_es: string
  title_en: string
  body_es: string
  body_en: string
  link_url: string | null
  expires_at: string | null
}

type StoredSubscription = {
  id: string
  endpoint: string
  p256dh: string
  auth: string
}

export type PushResult = {
  sent: number
  failed: number
  blocked: string | null
}

let vapidReady = false

function prepareVapid() {
  if (vapidReady) return

  webpush.setVapidDetails(
    Deno.env.get('VAPID_SUBJECT') ?? 'mailto:no-reply@nortia.local',
    requireEnv('VAPID_PUBLIC_KEY'),
    requireEnv('VAPID_PRIVATE_KEY'),
  )
  vapidReady = true
}

export async function sendPushForNotification(
  service: SupabaseClient,
  notification: NotificationForPush,
): Promise<PushResult> {
  if (notification.expires_at && new Date(notification.expires_at) <= new Date()) {
    return { sent: 0, failed: 0, blocked: 'expired' }
  }

  const { data: allowed, error: preferenceError } = await service.rpc(
    'notification_push_allowed',
    {
      target_user: notification.user_id,
      target_category: notification.category,
    },
  )

  if (preferenceError) throw preferenceError
  if (allowed !== 'allowed') {
    return { sent: 0, failed: 0, blocked: String(allowed) }
  }

  const [{ data: subscriptions, error: subscriptionError }, settingsResult] =
    await Promise.all([
      service
        .from('push_subscriptions')
        .select('id, endpoint, p256dh, auth')
        .eq('user_id', notification.user_id),
      service
        .from('user_settings')
        .select('locale')
        .eq('user_id', notification.user_id)
        .maybeSingle(),
    ])

  if (subscriptionError) throw subscriptionError

  const rows = (subscriptions ?? []) as StoredSubscription[]
  if (rows.length === 0) {
    return { sent: 0, failed: 0, blocked: null }
  }

  prepareVapid()

  const locale = settingsResult.data?.locale === 'en' ? 'en' : 'es'
  const actionUrl = notification.link_url || '/map'
  const payload = JSON.stringify({
    title: locale === 'en' ? notification.title_en : notification.title_es,
    body: locale === 'en' ? notification.body_en : notification.body_es,
    action_url: actionUrl,
    // Se mantiene `url` para los service workers ya instalados.
    url: actionUrl,
    tag: `nortia-${notification.id}`,
    notificationId: notification.id,
    category: notification.category,
  })

  let sent = 0
  let failed = 0
  const sentIds: string[] = []
  const staleIds: string[] = []

  await Promise.all(
    rows.map(async (subscription) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: subscription.endpoint,
            keys: {
              p256dh: subscription.p256dh,
              auth: subscription.auth,
            },
          },
          payload,
          { TTL: 3_600 },
        )
        sent += 1
        sentIds.push(subscription.id)
      } catch (error) {
        const statusCode = (error as { statusCode?: number }).statusCode
        if (statusCode === 404 || statusCode === 410) {
          staleIds.push(subscription.id)
        } else {
          failed += 1
          console.error('Push falló', statusCode ?? 'sin código', error)
        }
      }
    }),
  )

  if (staleIds.length > 0) {
    await service.from('push_subscriptions').delete().in('id', staleIds)
  }

  if (sentIds.length > 0) {
    await service
      .from('push_subscriptions')
      .update({ last_used_at: new Date().toISOString() })
      .in('id', sentIds)
  }

  return { sent, failed, blocked: null }
}
