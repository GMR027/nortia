import {
  handleOptions,
  json,
  requireServiceRole,
  serviceClient,
} from '../_shared/http.ts'
import {
  sendPushForNotification,
  type NotificationForPush,
} from '../_shared/push.ts'

type PushBody = {
  notification_id?: string
}

Deno.serve(async (request: Request) => {
  const options = handleOptions(request)
  if (options) return options

  if (request.method !== 'POST') {
    return json({ error: 'method_not_allowed' }, 405)
  }

  if (!requireServiceRole(request)) {
    return json({ error: 'forbidden' }, 403)
  }

  let body: PushBody
  try {
    body = (await request.json()) as PushBody
  } catch {
    return json({ error: 'invalid_json' }, 400)
  }

  const notificationId = body.notification_id?.trim()
  if (!notificationId) {
    return json({ error: 'missing_notification_id' }, 400)
  }

  try {
    const service = serviceClient()
    const { data, error } = await service
      .from('notifications')
      .select(
        'id, user_id, category, title_es, title_en, body_es, body_en, link_url, expires_at',
      )
      .eq('id', notificationId)
      .maybeSingle()

    if (error) {
      console.error('No se pudo leer el aviso', error)
      return json({ error: 'notification_read_failed' }, 500)
    }

    if (!data) {
      return json({ error: 'notification_not_found' }, 404)
    }

    const result = await sendPushForNotification(
      service,
      data as NotificationForPush,
    )

    return json({ notification_id: notificationId, ...result })
  } catch (error) {
    console.error('send-push falló', error)
    return json({ error: 'push_failed' }, 500)
  }
})
