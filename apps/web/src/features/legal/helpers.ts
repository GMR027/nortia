import type { LegalDocumentRow, LegalDocumentType } from './types'

function effectiveTime(document: LegalDocumentRow): number {
  const value = new Date(document.effective_at).getTime()
  return Number.isNaN(value) ? 0 : value
}

export function latestByType(
  documents: LegalDocumentRow[],
): LegalDocumentRow[] {
  const byType = new Map<LegalDocumentType, LegalDocumentRow>()

  for (const document of documents) {
    const current = byType.get(document.type)
    if (!current || effectiveTime(document) > effectiveTime(current)) {
      byType.set(document.type, document)
    }
  }

  return [...byType.values()]
}

export function latestActiveByType(
  documents: LegalDocumentRow[],
): LegalDocumentRow[] {
  return latestByType(documents.filter((document) => document.is_active))
}

export function missingLegalDocuments(
  required: LegalDocumentRow[],
  acceptedIds: Set<string>,
): LegalDocumentRow[] {
  return latestByType(required).filter(
    (document) => !acceptedIds.has(document.id),
  )
}

export function currentLegalDocument(
  documents: LegalDocumentRow[],
): LegalDocumentRow | null {
  const active = latestActiveByType(documents)
  if (active.length === 0) return documents[0] ?? null
  return active[0]
}
