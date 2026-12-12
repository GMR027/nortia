import {
  handleOptions,
  json,
  requireServiceRole,
  serviceClient,
} from '../_shared/http.ts'

const CATEGORIES = new Set([
  'system',
  'traffic',
  'updates',
  'social',
  'promotions',
])

const TYPES = new Set([
  'system',
  'place',
  'route',
  'offline',
  'support',
  'admin',
  'photo',
])

type NotifyBody = {
  user_id?: string
  category?: string
  type?: string
  title_es?: string
  title_en?: string
  body_es?: string
  body_en?: string
  data?: Record<string, unknown>
  link_url?: string | null
  expires_at?: string | null
}

function required(value: string | undefined): string | null {
  const clean = value?.trim()
  return clean ? clean : null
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

  let body: NotifyBody
  try {
    body = (await request.json()) as NotifyBody
  } catch {
    return json({ error: 'invalid_json' }, 400)
  }

  const userId = required(body.user_id)
  const titleEs = required(body.title_es)
  const titleEn = required(body.title_en)
  const bodyEs = required(body.body_es)
  const bodyEn = required(body.body_en)
  const category = body.category ?? 'system'
  const type = body.type ?? 'system'

  if (!userId || !titleEs || !titleEn || !bodyEs || !bodyEn) {
    return json({ error: 'missing_fields' }, 400)
  }
  if (!CATEGORIES.has(category)) {
    return json({ error: 'invalid_category' }, 400)
  }
  if (!TYPES.has(type)) {
    return json({ error: 'invalid_type' }, 400)
  }

  try {
    const service = serviceClient()
    const { data, error } = await service
      .from('notifications')
      .insert({
        user_id: userId,
        type,
        category,
        title_es: titleEs,
        title_en: titleEn,
        body_es: bodyEs,
        body_en: bodyEn,
        data: body.data ?? {},
        link_url: body.link_url ?? null,
        ...(body.expires_at ? { expires_at: body.expires_at } : {}),
      })
      .select('id')
      .single()

    if (error) {
      console.error('No se pudo crear el aviso', error)
      return json({ error: 'notification_create_failed' }, 500)
    }

    return json({ notification_id: data.id })
  } catch (error) {
    console.error('notify-user falló', error)
    return json({ error: 'notification_create_failed' }, 500)
  }
})
