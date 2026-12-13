import {
  authenticatedUser,
  handleOptions,
  json,
  serviceClient,
} from '../_shared/http.ts'

type ProfileRole = 'user' | 'admin' | 'super_admin'

type ProfileRow = {
  role: ProfileRole
}

type StorageObject = {
  bucket_id: string
  name: string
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
    const { error: removeError } = await service.storage
      .from(bucket)
      .remove(paths)
    if (removeError) throw removeError
  }
}

async function profileRole(
  service: ReturnType<typeof serviceClient>,
  userId: string,
): Promise<ProfileRole | null> {
  const { data, error } = await service
    .from('profiles')
    .select('role')
    .eq('id', userId)
    .maybeSingle()

  if (error) throw error
  return (data as ProfileRow | null)?.role ?? null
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

  let body: { user_id?: string }
  try {
    body = (await request.json()) as { user_id?: string }
  } catch {
    return json({ error: 'invalid_body' }, 400)
  }

  const targetUserId = body.user_id?.trim()
  if (!targetUserId) {
    return json({ error: 'missing_user' }, 400)
  }

  const service = serviceClient()
  let auditId: string | null = null

  try {
    const callerRole = await profileRole(service, auth.user.id)
    if (callerRole !== 'admin' && callerRole !== 'super_admin') {
      return json({ error: 'forbidden' }, 403)
    }

    if (targetUserId === auth.user.id) {
      return json({ error: 'cannot_delete_self' }, 400)
    }

    const targetRole = await profileRole(service, targetUserId)
    if (!targetRole) {
      return json({ error: 'user_not_found' }, 404)
    }

    if (targetRole === 'super_admin') {
      return json({ error: 'cannot_delete_super_admin' }, 403)
    }

    if (callerRole === 'admin' && targetRole === 'admin') {
      return json({ error: 'cannot_delete_admin' }, 403)
    }

    const { data: target } = await service.auth.admin.getUserById(targetUserId)
    const targetEmail = target.user?.email ?? null

    const { data: audit, error: auditError } = await service
      .from('admin_audit_log')
      .insert({
        admin_id: auth.user.id,
        admin_email: auth.user.email ?? null,
        action: 'user_deleted',
        entity_type: 'user',
        entity_id: targetUserId,
        details: {
          email: targetEmail,
          role: targetRole,
          deleted_at: new Date().toISOString(),
        },
      })
      .select('id')
      .single()

    if (auditError || !audit) {
      console.error('admin delete audit insert failed', auditError)
      return json({ error: 'delete_failed' }, 500)
    }

    auditId = audit.id

    try {
      await removeUserStorage(service, targetUserId)
    } catch (storageError) {
      console.error('admin delete storage cleanup failed', storageError)
      await service.from('admin_audit_log').delete().eq('id', auditId)
      return json({ error: 'storage_cleanup_failed' }, 500)
    }

    const { error: deleteError } = await service.auth.admin.deleteUser(
      targetUserId,
    )
    if (deleteError) {
      console.error('admin delete auth user failed', deleteError)
      await service.from('admin_audit_log').delete().eq('id', auditId)
      return json({ error: 'delete_failed' }, 500)
    }

    return json({ deleted: true })
  } catch (error) {
    console.error('admin-delete-user failed', error)
    if (auditId) {
      await service.from('admin_audit_log').delete().eq('id', auditId)
    }
    return json({ error: 'delete_failed' }, 500)
  }
})
