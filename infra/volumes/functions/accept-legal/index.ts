import {
  authenticatedUser,
  handleOptions,
  json,
  serviceClient,
} from '../_shared/http.ts'
import {
  recordLegalAcceptances,
  type LegalDocument,
} from '../_shared/legal.ts'

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type AcceptBody = {
  document_ids?: string[]
}

Deno.serve(async (request: Request) => {
  const options = handleOptions(request)
  if (options) return options

  if (request.method !== 'POST') {
    return json({ error: 'method_not_allowed' }, 405)
  }

  const auth = await authenticatedUser(request)
  if (!auth.user) {
    return json({ error: auth.error ?? 'invalid_token' }, 401)
  }

  let body: AcceptBody
  try {
    body = (await request.json()) as AcceptBody
  } catch {
    return json({ error: 'invalid_json' }, 400)
  }

  const ids = [...new Set(
    (Array.isArray(body.document_ids) ? body.document_ids : [])
      .filter((value): value is string => typeof value === 'string')
      .map((value) => value.trim())
      .filter((value) => UUID.test(value)),
  )]

  if (ids.length === 0 || ids.length > 10) {
    return json({ error: 'invalid_documents' }, 400)
  }

  try {
    const service = serviceClient()
    const { data, error } = await service
      .from('legal_documents')
      .select(
        'id,type,version,title_es,title_en,effective_at,requires_reacceptance,is_active',
      )
      .in('id', ids)
      .eq('is_active', true)
      .eq('requires_reacceptance', true)

    if (error) {
      console.error('No se pudieron leer los documentos legales', error)
      return json({ error: 'legal_read_failed' }, 500)
    }

    const documents = (data ?? []) as LegalDocument[]
    if (documents.length !== ids.length) {
      return json({ error: 'invalid_documents' }, 400)
    }

    const accepted = await recordLegalAcceptances(
      service,
      auth.user.id,
      documents,
      request,
    )

    return json({ accepted })
  } catch (error) {
    console.error('accept-legal falló', error)
    return json({ error: 'legal_accept_failed' }, 500)
  }
})
