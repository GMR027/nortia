import { supabase } from '../../lib/supabase'
import type {
  LegalAcceptance,
  LegalDocumentRow,
  LegalDocumentType,
} from './types'

const LEGAL_COLUMNS =
  'id,type,version,title_es,title_en,content_es,content_en,effective_at,is_active,requires_reacceptance,created_at'

export async function fetchLegalDocuments(
  type: LegalDocumentType,
): Promise<LegalDocumentRow[]> {
  const { data, error } = await supabase
    .from('legal_documents')
    .select(LEGAL_COLUMNS)
    .eq('type', type)
    .order('effective_at', { ascending: false })

  if (error) throw error
  return (data ?? []) as LegalDocumentRow[]
}

export async function fetchActiveLegalDocuments(): Promise<
  LegalDocumentRow[]
> {
  const { data, error } = await supabase
    .from('legal_documents')
    .select(LEGAL_COLUMNS)
    .eq('is_active', true)
    .order('effective_at', { ascending: false })

  if (error) throw error
  return (data ?? []) as LegalDocumentRow[]
}

export async function fetchRequiredLegalDocuments(): Promise<
  LegalDocumentRow[]
> {
  const { data, error } = await supabase
    .from('legal_documents')
    .select(LEGAL_COLUMNS)
    .eq('is_active', true)
    .eq('requires_reacceptance', true)
    .order('effective_at', { ascending: false })

  if (error) throw error
  return (data ?? []) as LegalDocumentRow[]
}

export async function fetchLegalAcceptances(
  userId: string,
): Promise<LegalAcceptance[]> {
  const { data, error } = await supabase
    .from('legal_acceptances')
    .select('document_id,accepted_at,ip_hash')
    .eq('user_id', userId)

  if (error) throw error
  return (data ?? []) as LegalAcceptance[]
}

export async function acceptLegalDocuments(
  documentIds: string[],
): Promise<string[]> {
  const { data, error } = await supabase.functions.invoke<{
    accepted?: string[]
    error?: string
  }>('accept-legal', {
    body: { document_ids: documentIds },
  })

  if (error) throw error
  if (!data?.accepted) throw new Error('legal_accept_failed')
  return data.accepted
}
