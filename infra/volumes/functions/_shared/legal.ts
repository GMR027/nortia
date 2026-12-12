import type { SupabaseClient } from '@supabase/supabase-js'
import { requireEnv } from './http.ts'

export type LegalDocument = {
  id: string
  type: string
  version: string
  title_es: string
  title_en: string
  effective_at: string
  requires_reacceptance: boolean
  is_active: boolean
}

const LEGAL_COLUMNS =
  'id,type,version,title_es,title_en,effective_at,requires_reacceptance,is_active'

export function requestIp(request: Request): string {
  const real = request.headers.get('x-real-ip')?.trim()
  if (real) return real

  const forwarded = request.headers
    .get('x-forwarded-for')
    ?.split(',')[0]
    ?.trim()
  if (forwarded) return forwarded

  return request.headers.get('cf-connecting-ip')?.trim() || 'unknown'
}

export async function hashIp(ip: string): Promise<string> {
  const data = new TextEncoder().encode(`${ip}${requireEnv('LEGAL_IP_SALT')}`)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

export async function latestActiveLegalDocs(
  service: SupabaseClient,
  types: string[] = ['terms', 'privacy'],
): Promise<LegalDocument[]> {
  const { data, error } = await service
    .from('legal_documents')
    .select(LEGAL_COLUMNS)
    .in('type', types)
    .eq('is_active', true)
    .order('effective_at', { ascending: false })

  if (error) throw error

  const seen = new Set<string>()
  return ((data ?? []) as LegalDocument[]).filter((document) => {
    if (seen.has(document.type)) return false
    seen.add(document.type)
    return true
  })
}

export async function recordLegalAcceptances(
  service: SupabaseClient,
  userId: string,
  documents: LegalDocument[],
  request: Request,
): Promise<string[]> {
  if (documents.length === 0) return []

  const ipHash = await hashIp(requestIp(request))
  const userAgent = request.headers.get('user-agent')?.slice(0, 500) ?? null
  const rows = documents.map((document) => ({
    user_id: userId,
    document_id: document.id,
    ip_hash: ipHash,
    user_agent: userAgent,
  }))

  const { error } = await service
    .from('legal_acceptances')
    .upsert(rows, {
      onConflict: 'user_id,document_id',
      ignoreDuplicates: false,
    })

  if (error) throw error
  return documents.map((document) => document.id)
}
