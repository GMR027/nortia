import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, accept-profile, content-profile',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Expose-Headers': 'sb-error-code',
}

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  })
}

export function handleOptions(request: Request): Response | null {
  if (request.method !== 'OPTIONS') return null
  return new Response(null, { status: 204, headers: CORS_HEADERS })
}

export function bearerToken(request: Request): string | null {
  const header = request.headers.get('authorization') ?? ''
  const match = /^Bearer\s+(.+)$/i.exec(header.trim())
  return match?.[1] ?? null
}

export function requireEnv(name: string): string {
  const value = Deno.env.get(name)
  if (!value) throw new Error(`Falta ${name}`)
  return value
}

export function anonClient(): SupabaseClient {
  return createClient(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_ANON_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}

export function serviceClient(): SupabaseClient {
  return createClient(
    requireEnv('SUPABASE_URL'),
    requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
    {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    },
  )
}

/**
 * Las funciones internas (push y creación de avisos) no las llama el navegador:
 * las llama la base de datos o el propio backend con la llave de servicio.
 */
export function requireServiceRole(request: Request): boolean {
  const token = bearerToken(request)
  const expected =
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SERVICE_ROLE_KEY')
  return Boolean(token && expected && token === expected)
}

/** Nivel de la sesión según el token. Solo se usa tras validarlo con Auth. */
function assuranceLevel(token: string): string | null {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return (JSON.parse(atob(payload)) as { aal?: string }).aal ?? null
  } catch {
    return null
  }
}

export async function authenticatedUser(request: Request) {
  const token = bearerToken(request)
  if (!token) return { user: null, token: null, error: 'missing_token' }

  const client = anonClient()
  const { data, error } = await client.auth.getUser(token)

  if (error || !data.user) {
    return { user: null, token: null, error: 'invalid_token' }
  }

  // Las funciones usan la llave de servicio, así que las políticas de la base no
  // las frenan: el segundo paso se exige aquí.
  const hasSecondFactor = (data.user.factors ?? []).some(
    (factor) =>
      factor.status === 'verified' &&
      (factor.factor_type as string) !== 'recovery_code',
  )
  if (hasSecondFactor && assuranceLevel(token) !== 'aal2') {
    return { user: null, token: null, error: 'mfa_required' }
  }

  return { user: data.user, token, error: null }
}
