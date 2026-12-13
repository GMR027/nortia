import {
  authenticatedUser,
  handleOptions,
  json,
  serviceClient,
} from '../_shared/http.ts'

type ProfileRole = 'user' | 'admin' | 'super_admin'

type TargetProfile = {
  role: ProfileRole
  banned_at: string | null
  ban_expires_at: string | null
  ban_reason: string | null
  banned_by: string | null
}

const HOUR_MS = 60 * 60 * 1000
const PERMANENT_BAN_DURATION = '876000h'
const ALLOWED_DURATIONS = new Set([24, 168, 720])

function isAdminRole(role: ProfileRole | null): boolean {
  return role === 'admin' || role === 'super_admin'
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
  return (data as { role: ProfileRole } | null)?.role ?? null
}

async function targetProfile(
  service: ReturnType<typeof serviceClient>,
  userId: string,
): Promise<TargetProfile | null> {
  const { data, error } = await service
    .from('profiles')
    .select('role,banned_at,ban_expires_at,ban_reason,banned_by')
    .eq('id', userId)
    .maybeSingle()

  if (error) throw error
  return (data as TargetProfile | null) ?? null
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

  let body: {
    user_id?: string
    action?: 'ban' | 'unban'
    duration_hours?: number | null
    reason?: string
  }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return json({ error: 'invalid_body' }, 400)
  }

  const targetUserId = body.user_id?.trim()
  if (!targetUserId) {
    return json({ error: 'missing_user' }, 400)
  }

  const action = body.action === 'unban' ? 'unban' : 'ban'
  const service = serviceClient()
  let auditId: string | null = null

  try {
    const callerRole = await profileRole(service, auth.user.id)
    if (!isAdminRole(callerRole)) {
      return json({ error: 'forbidden' }, 403)
    }

    if (targetUserId === auth.user.id) {
      return json({ error: 'cannot_ban_self' }, 400)
    }

    const target = await targetProfile(service, targetUserId)
    if (!target) {
      return json({ error: 'user_not_found' }, 404)
    }

    if (target.role !== 'user') {
      return json({ error: 'cannot_ban_admin' }, 403)
    }

    if (action === 'unban') {
      if (!target.banned_at) {
        return json({ error: 'user_not_banned' }, 400)
      }

      const { data: audit, error: auditError } = await service
        .from('admin_audit_log')
        .insert({
          admin_id: auth.user.id,
          admin_email: auth.user.email ?? null,
          action: 'user_unbanned',
          entity_type: 'user',
          entity_id: targetUserId,
          details: { previous_expires_at: target.ban_expires_at },
        })
        .select('id')
        .single()

      if (auditError || !audit) {
        console.error('admin unban audit insert failed', auditError)
        return json({ error: 'ban_failed' }, 500)
      }
      auditId = audit.id

      const { error: profileError } = await service
        .from('profiles')
        .update({
          banned_at: null,
          ban_expires_at: null,
          ban_reason: null,
          banned_by: null,
        })
        .eq('id', targetUserId)

      if (profileError) {
        await service.from('admin_audit_log').delete().eq('id', auditId)
        return json({ error: 'ban_failed' }, 500)
      }

      const { error: authError } = await service.auth.admin.updateUserById(
        targetUserId,
        { ban_duration: 'none' },
      )

      if (authError) {
        console.error('admin unban auth update failed', authError)
        await service
          .from('profiles')
          .update({
            banned_at: target.banned_at,
            ban_expires_at: target.ban_expires_at,
            ban_reason: target.ban_reason,
            banned_by: target.banned_by,
          })
          .eq('id', targetUserId)
        await service.from('admin_audit_log').delete().eq('id', auditId)
        return json({ error: 'ban_failed' }, 500)
      }

      return json({ unbanned: true })
    }

    const reason = body.reason?.trim() ?? ''
    if (reason.length < 4) {
      return json({ error: 'missing_reason' }, 400)
    }

    const permanent = !body.duration_hours
    const hours = body.duration_hours
    if (!permanent && !ALLOWED_DURATIONS.has(Number(hours))) {
      return json({ error: 'invalid_duration' }, 400)
    }

    const bannedAt = new Date().toISOString()
    const expiresAt = permanent
      ? null
      : new Date(Date.now() + Number(hours) * HOUR_MS).toISOString()
    const banDuration = permanent
      ? PERMANENT_BAN_DURATION
      : `${Number(hours)}h`

    const { data: audit, error: auditError } = await service
      .from('admin_audit_log')
      .insert({
        admin_id: auth.user.id,
        admin_email: auth.user.email ?? null,
        action: 'user_banned',
        entity_type: 'user',
        entity_id: targetUserId,
        details: {
          reason,
          permanent,
          duration_hours: permanent ? null : Number(hours),
          expires_at: expiresAt,
        },
      })
      .select('id')
      .single()

    if (auditError || !audit) {
      console.error('admin ban audit insert failed', auditError)
      return json({ error: 'ban_failed' }, 500)
    }
    auditId = audit.id

    const { error: profileError } = await service
      .from('profiles')
      .update({
        banned_at: bannedAt,
        ban_expires_at: expiresAt,
        ban_reason: reason,
        banned_by: auth.user.id,
      })
      .eq('id', targetUserId)

    if (profileError) {
      await service.from('admin_audit_log').delete().eq('id', auditId)
      return json({ error: 'ban_failed' }, 500)
    }

    const { error: authError } = await service.auth.admin.updateUserById(
      targetUserId,
      { ban_duration: banDuration },
    )

    if (authError) {
      console.error('admin ban auth update failed', authError)
      await service
        .from('profiles')
        .update({
          banned_at: target.banned_at,
          ban_expires_at: target.ban_expires_at,
          ban_reason: target.ban_reason,
          banned_by: target.banned_by,
        })
        .eq('id', targetUserId)
      await service.from('admin_audit_log').delete().eq('id', auditId)
      return json({ error: 'ban_failed' }, 500)
    }

    return json({
      banned: true,
      permanent,
      banned_until: expiresAt,
    })
  } catch (error) {
    console.error('admin-ban-user failed', error)
    if (auditId) {
      await service.from('admin_audit_log').delete().eq('id', auditId)
    }
    return json({ error: 'ban_failed' }, 500)
  }
})
