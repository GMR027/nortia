export type LegalDocumentType =
  | 'terms'
  | 'privacy'
  | 'cookies'
  | 'legal_notice'

export type LegalDocumentRow = {
  id: string
  type: LegalDocumentType
  version: string
  title_es: string
  title_en: string
  content_es: string
  content_en: string
  effective_at: string
  is_active: boolean
  requires_reacceptance: boolean
  created_at: string
}

export type LegalAcceptance = {
  document_id: string
  accepted_at: string
  ip_hash: string | null
}

export const LEGAL_TYPES: LegalDocumentType[] = [
  'terms',
  'privacy',
  'cookies',
  'legal_notice',
]

export const LEGAL_DOCUMENTS_QUERY_KEY = 'legal-documents'
export const LEGAL_ACCEPTANCES_QUERY_KEY = 'legal-acceptances'

export function legalTypeToSlug(type: LegalDocumentType): string {
  return type === 'legal_notice' ? 'legal-notice' : type
}

export function legalSlugToType(slug: string | undefined): LegalDocumentType | null {
  if (slug === 'legal-notice') return 'legal_notice'
  if (slug === 'terms' || slug === 'privacy' || slug === 'cookies') {
    return slug
  }
  return null
}

export function legalTitle(
  document: LegalDocumentRow,
  locale: string,
): string {
  return locale === 'en' ? document.title_en : document.title_es
}

export function legalContent(
  document: LegalDocumentRow,
  locale: string,
): string {
  return locale === 'en' ? document.content_en : document.content_es
}
