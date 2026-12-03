import {
  authenticatedUser,
  handleOptions,
  json,
  requireEnv,
  serviceClient,
} from '../_shared/http.ts'

type StorageObject = {
  bucket_id: string
  name: string
}

async function sha256Hmac(value: string): Promise<string> {
  const secret = requireEnv('DELETION_HASH_SECRET')
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(value.toLowerCase()),
  )

  return Array.from(new Uint8Array(signature))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

async function latestTermsAcceptance(
  service: ReturnType<typeof serviceClient>,
  userId: string,
): Promise<string | null> {
  const { data: documents } = await service
    .from('legal_documents')
    .select('id')
    .eq('type', 'terms')

  const documentIds = (documents ?? []).map((document) => document.id)
  if (documentIds.length === 0) return null

  const { data: acceptance } = await service
    .from('legal_acceptances')
    .select('accepted_at')
    .eq('user_id', userId)
    .in('document_id', documentIds)
    .order('accepted_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  return acceptance?.accepted_at ?? null
}

async function removeUserStorage(
  service: ReturnType<typeof serviceClient>,
  userId: string,
): Promise<void> {
  const { data, error } = await service
    .schema('storage')
    .from('objects')
    .select('bucket_id,name')
    .like('name', `${userId}/%`)

  if (error) throw error

  const objects = (data ?? []) as StorageObject[]
  const byBucket = new Map<string, string[]>()

  for (const object of objects) {
    const paths = byBucket.get(object.bucket_id) ?? []
    paths.push(object.name)
    byBucket.set(object.bucket_id, paths)
  }

  for (const [bucket, paths] of byBucket) {
    if (paths.length === 0) continue
    const { error: removeError } = await service.storage.from(bucket).remove(paths)
    if (removeError) throw removeError
  }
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

  const service = serviceClient()
  let auditId: string | null = null

  try {
    const termsAcceptedAt = await latestTermsAcceptance(service, auth.user.id)
    const emailHash = await sha256Hmac(auth.user.email ?? auth.user.id)

    const { data: audit, error: auditError } = await service
      .from('admin_audit_log')
      .insert({
        action: 'account_deleted',
        entity_type: 'user',
        entity_id: emailHash,
        details: {
          email_hash: emailHash,
          terms_accepted_at: termsAcceptedAt,
          deleted_at: new Date().toISOString(),
        },
      })
      .select('id')
      .single()

    if (auditError || !audit) {
      console.error('delete audit insert failed', auditError)
      return json({ error: 'delete_failed' }, 500)
    }

    auditId = audit.id

    try {
      await removeUserStorage(service, auth.user.id)
    } catch (storageError) {
      console.error('delete storage cleanup failed', storageError)
      await service.from('admin_audit_log').delete().eq('id', auditId)
      return json({ error: 'storage_cleanup_failed' }, 500)
    }

    const { error: deleteError } = await service.auth.admin.deleteUser(auth.user.id)

    if (deleteError) {
      console.error('delete auth user failed', deleteError)
      await service.from('admin_audit_log').delete().eq('id', auditId)
      return json({ error: 'delete_failed' }, 500)
    }

    return json({ deleted: true })
  } catch (error) {
    console.error('delete-account failed', error)

    if (auditId) {
      await service.from('admin_audit_log').delete().eq('id', auditId)
    }

    return json({ error: 'delete_failed' }, 500)
  }
})
