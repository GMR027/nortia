import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { TOTP, NobleCryptoPlugin, ScureBase32Plugin } from 'otplib'

export const MAILHOG_URL = 'http://localhost:8025'

type MailhogAddress = { Mailbox?: string; Domain?: string }
export type MailhogMessage = {
  ID: string
  To?: MailhogAddress[]
  Content?: { Body?: string }
}

let cachedEnv: Record<string, string> | null = null

export function readEnv(): Record<string, string> {
  if (cachedEnv) return cachedEnv

  try {
    const raw = readFileSync(resolve(process.cwd(), '.env'), 'utf8')
    const entries: Array<[string, string]> = []

    for (const line of raw.split(/\r?\n/)) {
      const match = /^([A-Z0-9_]+)=(.*)$/.exec(line)
      if (!match) continue
      entries.push([match[1], match[2].replace(/^["']|["']$/g, '')])
    }

    cachedEnv = Object.fromEntries(entries)
    return cachedEnv
  } catch {
    cachedEnv = {}
    return cachedEnv
  }
}

export function decodeQuotedPrintable(value: string): string {
  return value
    .replace(/=\r?\n/g, '')
    .replace(/=([0-9a-f]{2})/gi, (_, hex: string) =>
      String.fromCharCode(Number.parseInt(hex, 16)),
    )
    .replace(/&amp;/g, '&')
}

export async function getMessages(): Promise<MailhogMessage[]> {
  const response = await fetch(`${MAILHOG_URL}/api/v2/messages`)
  if (!response.ok) return []
  const data = (await response.json()) as { items?: MailhogMessage[] }
  return data.items ?? []
}

function recipients(message: MailhogMessage): string[] {
  return (message.To ?? []).map((address) =>
    `${address.Mailbox ?? ''}@${address.Domain ?? ''}`.toLowerCase(),
  )
}

export async function waitForEmailBody(
  email: string,
  timeoutMs = 20_000,
): Promise<string> {
  const deadline = Date.now() + timeoutMs

  while (Date.now() < deadline) {
    for (const message of await getMessages()) {
      if (!recipients(message).includes(email.toLowerCase())) continue
      return decodeQuotedPrintable(message.Content?.Body ?? '')
    }

    await new Promise((done) => setTimeout(done, 400))
  }

  throw new Error(`No llegó el correo para ${email}`)
}

export async function waitForEmailLink(
  email: string,
  options: { includes?: string; timeoutMs?: number } = {},
): Promise<string> {
  const body = await waitForEmailBody(email, options.timeoutMs)
  const matches = [...body.matchAll(/href="([^"]+)"/g)].map((match) => match[1])
  const link = matches.find((value) => !options.includes || value.includes(options.includes))

  if (!link) throw new Error(`No encontré el enlace esperado para ${email}`)
  return link
}

export async function waitForEmailCode(
  email: string,
  timeoutMs = 20_000,
): Promise<string> {
  const body = await waitForEmailBody(email, timeoutMs)
  const match = />\s*(\d{6})\s*</.exec(body) ?? /\b(\d{6})\b/.exec(body)

  if (!match) throw new Error(`No encontré el código de 6 dígitos para ${email}`)
  return match[1]
}

export async function createConfirmedUser(
  email: string,
  password: string,
  username?: string,
): Promise<string> {
  const env = readEnv()
  const baseUrl = env.SUPABASE_URL
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SERVICE_ROLE_KEY

  if (!baseUrl || !serviceKey) {
    throw new Error('Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en .env')
  }

  const response = await fetch(`${baseUrl}/auth/v1/admin/users`, {
    method: 'POST',
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, password, email_confirm: true }),
  })

  if (!response.ok) {
    throw new Error(`No pudimos crear la cuenta de prueba: ${response.status}`)
  }

  const data = (await response.json()) as { id: string }

  await fetch(`${baseUrl}/rest/v1/profiles?on_conflict=id`, {
    method: 'POST',
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify({
      id: data.id,
      display_name: email.split('@')[0],
      onboarded_at: new Date().toISOString(),
      ...(username ? { username } : {}),
    }),
  })

  // La ubicación empieza apagada; estas cuentas ya pasaron la bienvenida.
  await fetch(`${baseUrl}/rest/v1/user_settings?on_conflict=user_id`, {
    method: 'POST',
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify({ user_id: data.id, location_consent: true }),
  })

  // Los usuarios de prueba aceptan los documentos legales vigentes para no
  // chocar con el modal de reaceptación.
  const legalResponse = await fetch(
    `${baseUrl}/rest/v1/legal_documents?select=id&is_active=eq.true&requires_reacceptance=eq.true`,
    {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
    },
  )

  if (legalResponse.ok) {
    const documents = (await legalResponse.json()) as Array<{ id: string }>
    if (documents.length > 0) {
      await fetch(
        `${baseUrl}/rest/v1/legal_acceptances?on_conflict=user_id,document_id`,
        {
          method: 'POST',
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
            'Content-Type': 'application/json',
            Prefer: 'resolution=merge-duplicates,return=minimal',
          },
          body: JSON.stringify(
            documents.map((document) => ({
              user_id: data.id,
              document_id: document.id,
              user_agent: 'e2e',
            })),
          ),
        },
      )
    }
  }

  return data.id
}

export async function findUserByEmail(email: string): Promise<string | null> {
  const env = readEnv()
  const baseUrl = env.SUPABASE_URL
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SERVICE_ROLE_KEY
  if (!baseUrl || !serviceKey) return null

  const response = await fetch(
    `${baseUrl}/auth/v1/admin/users?page=1&per_page=200`,
    {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
    },
  )
  if (!response.ok) return null

  const data = (await response.json()) as {
    users?: Array<{ id: string; email?: string | null }>
  }
  const normalized = email.toLowerCase()
  return (
    data.users?.find((user) => user.email?.toLowerCase() === normalized)?.id ??
    null
  )
}

export async function getLegalAcceptances(userId: string): Promise<
  Array<{ document_id: string; ip_hash: string | null }>
> {
  const env = readEnv()
  const baseUrl = env.SUPABASE_URL
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SERVICE_ROLE_KEY
  if (!baseUrl || !serviceKey) return []

  const response = await fetch(
    `${baseUrl}/rest/v1/legal_acceptances?select=document_id,ip_hash&user_id=eq.${userId}`,
    {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
    },
  )
  if (!response.ok) return []
  return (await response.json()) as Array<{
    document_id: string
    ip_hash: string | null
  }>
}

export async function promoteAdmin(
  userId: string,
  role: 'admin' | 'super_admin' = 'super_admin',
): Promise<void> {
  const env = readEnv()
  const baseUrl = env.SUPABASE_URL
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SERVICE_ROLE_KEY

  if (!baseUrl || !serviceKey) {
    throw new Error('Faltan SUPABASE_URL o SERVICE_ROLE_KEY en .env')
  }

  const response = await fetch(
    `${baseUrl}/rest/v1/profiles?id=eq.${userId}`,
    {
      method: 'PATCH',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({ role }),
    },
  )

  if (!response.ok) {
    throw new Error(`No pudimos promover la cuenta: ${response.status}`)
  }
}

export async function setMapStyle(
  userId: string,
  style: 'auto' | 'mercedes' | 'dark' | 'satellite',
): Promise<void> {
  const env = readEnv()
  const baseUrl = env.SUPABASE_URL
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SERVICE_ROLE_KEY

  if (!baseUrl || !serviceKey) return

  await fetch(`${baseUrl}/rest/v1/user_settings?user_id=eq.${userId}`, {
    method: 'PATCH',
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify({ map_style: style }),
  })
}

export async function setPerformanceMode(
  userId: string,
  mode: 'auto' | 'fast' | 'detailed',
): Promise<void> {
  const env = readEnv()
  const baseUrl = env.SUPABASE_URL
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SERVICE_ROLE_KEY

  if (!baseUrl || !serviceKey) return

  await fetch(`${baseUrl}/rest/v1/user_settings?user_id=eq.${userId}`, {
    method: 'PATCH',
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify({ performance_mode: mode }),
  })
}

export async function getUserSettings(
  userId: string,
  select: string,
): Promise<Record<string, unknown> | null> {
  const env = readEnv()
  const baseUrl = env.SUPABASE_URL
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SERVICE_ROLE_KEY
  if (!baseUrl || !serviceKey) return null

  const response = await fetch(
    `${baseUrl}/rest/v1/user_settings?user_id=eq.${userId}&select=${encodeURIComponent(select)}`,
    {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
    },
  )

  if (!response.ok) return null
  const rows = (await response.json()) as Array<Record<string, unknown>>
  return rows[0] ?? null
}

export async function getProfileVisibility(
  userId: string,
): Promise<string | null> {
  const env = readEnv()
  const baseUrl = env.SUPABASE_URL
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SERVICE_ROLE_KEY
  if (!baseUrl || !serviceKey) return null

  const response = await fetch(
    `${baseUrl}/rest/v1/profiles?id=eq.${userId}&select=profile_visibility`,
    {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
    },
  )

  if (!response.ok) return null
  const rows = (await response.json()) as Array<{ profile_visibility: string }>
  return rows[0]?.profile_visibility ?? null
}

export async function getOfflineRegion(
  slug: string,
): Promise<{ id: string; size_bytes: number; version: string } | null> {
  const env = readEnv()
  const baseUrl = env.SUPABASE_URL
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SERVICE_ROLE_KEY

  if (!baseUrl || !serviceKey) return null

  const response = await fetch(
    `${baseUrl}/rest/v1/offline_regions?select=id,size_bytes,version&slug=eq.${encodeURIComponent(slug)}`,
    {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
    },
  )

  if (!response.ok) return null
  const rows = (await response.json()) as Array<{
    id: string
    size_bytes: number
    version: string
  }>
  return rows[0] ?? null
}

export async function getOfflineDownload(
  userId: string,
  regionId: string,
): Promise<{
  status: string
  progress_percent: number
  downloaded_bytes: number
  last_error: string | null
} | null> {
  const env = readEnv()
  const baseUrl = env.SUPABASE_URL
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SERVICE_ROLE_KEY

  if (!baseUrl || !serviceKey) return null

  const response = await fetch(
    `${baseUrl}/rest/v1/offline_downloads?select=status,progress_percent,downloaded_bytes,last_error&user_id=eq.${userId}&region_id=eq.${regionId}`,
    {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
    },
  )

  if (!response.ok) return null
  const rows = (await response.json()) as Array<{
    status: string
    progress_percent: number
    downloaded_bytes: number
    last_error: string | null
  }>
  return rows[0] ?? null
}

export async function setUsername(userId: string, username: string): Promise<void> {
  const env = readEnv()
  const baseUrl = env.SUPABASE_URL
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SERVICE_ROLE_KEY

  if (!baseUrl || !serviceKey) return

  await fetch(`${baseUrl}/rest/v1/profiles?id=eq.${userId}`, {
    method: 'PATCH',
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify({ username }),
  })
}

export async function getProfile(userId: string): Promise<{
  display_name: string | null
  username: string | null
  avatar_url: string | null
} | null> {
  const env = readEnv()
  const baseUrl = env.SUPABASE_URL
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SERVICE_ROLE_KEY

  if (!baseUrl || !serviceKey) return null

  const response = await fetch(
    `${baseUrl}/rest/v1/profiles?select=display_name,username,avatar_url&id=eq.${userId}`,
    {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
    },
  )

  if (!response.ok) return null
  const data = (await response.json()) as Array<{
    display_name: string | null
    username: string | null
    avatar_url: string | null
  }>

  return data[0] ?? null
}

export async function setVehicleProfile(
  userId: string,
  vehicleProfile: Record<string, unknown>,
): Promise<void> {
  const env = readEnv()
  const baseUrl = env.SUPABASE_URL
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SERVICE_ROLE_KEY

  if (!baseUrl || !serviceKey) return

  await fetch(`${baseUrl}/rest/v1/user_settings?user_id=eq.${userId}`, {
    method: 'PATCH',
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify({ vehicle_profile: vehicleProfile }),
  })
}

export async function setTwoFactorMethod(
  userId: string,
  method: 'none' | 'email' | 'totp',
): Promise<void> {
  const env = readEnv()
  const baseUrl = env.SUPABASE_URL
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SERVICE_ROLE_KEY

  if (!baseUrl || !serviceKey) return

  await fetch(`${baseUrl}/rest/v1/user_settings?user_id=eq.${userId}`, {
    method: 'PATCH',
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify({ two_factor_method: method }),
  })
}

export async function deleteUser(userId: string): Promise<void> {
  const env = readEnv()
  const baseUrl = env.SUPABASE_URL
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SERVICE_ROLE_KEY

  if (!baseUrl || !serviceKey) return

  try {
    const objectsResponse = await fetch(
      `${baseUrl}/rest/v1/objects?select=bucket_id,name&name=like.${encodeURIComponent(`${userId}/%`)}`,
      {
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          'Accept-Profile': 'storage',
        },
      },
    )

    if (objectsResponse.ok) {
      const objects = (await objectsResponse.json()) as Array<{
        bucket_id: string
        name: string
      }>

      const byBucket = new Map<string, string[]>()
      for (const object of objects) {
        const paths = byBucket.get(object.bucket_id) ?? []
        paths.push(object.name)
        byBucket.set(object.bucket_id, paths)
      }

      for (const [bucket, paths] of byBucket) {
        for (const path of paths) {
          await fetch(`${baseUrl}/storage/v1/object/${bucket}/${path}`, {
            method: 'DELETE',
            headers: {
              apikey: serviceKey,
              Authorization: `Bearer ${serviceKey}`,
            },
          })
        }
      }
    }

    await fetch(`${baseUrl}/auth/v1/admin/users/${userId}`, {
      method: 'DELETE',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
    })
  } catch {
    // La limpieza es best-effort.
  }
}

export async function clearMailFor(email: string): Promise<void> {
  try {
    for (const message of await getMessages()) {
      if (recipients(message).includes(email.toLowerCase())) {
        await fetch(`${MAILHOG_URL}/api/v1/messages/${message.ID}`, {
          method: 'DELETE',
        })
      }
    }
  } catch {
    // Mailhog puede estar apagado; no ocultamos el resultado principal.
  }
}

export async function totpCode(secret: string): Promise<string> {
  const totp = new TOTP({
    secret: secret.replace(/\s+/g, '').toUpperCase(),
    crypto: new NobleCryptoPlugin(),
    base32: new ScureBase32Plugin(),
  })

  return totp.generate()
}
