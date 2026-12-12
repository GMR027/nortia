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

const CATEGORIES = new Set([
  'system',
  'traffic',
  'updates',
  'social',
  'promotions',
])

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type PushBody = {
  notification_id?: string
  user_id?: string
  title?: string
  body?: string
  action_url?: string
  category?: string
}

function clean(value: string | undefined): string | null {
  const trimmed = value?.trim()
  return trimmed ? trimmed : null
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

  try {
    const service = serviceClient()
    const notificationId = clean(body.notification_id)

    if (notificationId) {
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
    }

    // Camino directo de 10.2: permite enviar un push sin crear antes una fila
    // en notifications. Sigue siendo una llamada interna con llave de servicio.
    const userId = clean(body.user_id)
    const title = clean(body.title)
    const message = clean(body.body)
    const category = clean(body.category) ?? 'system'
    const actionUrl = clean(body.action_url) ?? '/map'

    if (!userId || !title || !message) {
      return json({ error: 'missing_fields' }, 400)
    }
    if (!UUID.test(userId)) {
      return json({ error: 'invalid_user_id' }, 400)
    }
    if (!CATEGORIES.has(category)) {
      return json({ error: 'invalid_category' }, 400)
    }

    const result = await sendPushForNotification(service, {
      id: crypto.randomUUID(),
      user_id: userId,
      category,
      title_es: title,
      title_en: title,
      body_es: message,
      body_en: message,
      link_url: actionUrl,
      expires_at: null,
    })

    return json({ mode: 'direct', ...result })
  } catch (error) {
    console.error('send-push falló', error)
    return json({ error: 'push_failed' }, 500)
  }
})
