import { describe, expect, it } from 'vitest'
import {
  currentLegalDocument,
  latestActiveByType,
  missingLegalDocuments,
} from './helpers'
import type { LegalDocumentRow } from './types'

function doc(
  overrides: Partial<LegalDocumentRow> & {
    id?: string
    type?: LegalDocumentRow['type']
    version?: string
  } = {},
): LegalDocumentRow {
  return {
    id: overrides.id ?? crypto.randomUUID(),
    type: overrides.type ?? 'terms',
    version: overrides.version ?? '1.0',
    title_es: 'Documento',
    title_en: 'Document',
    content_es: '# Texto',
    content_en: '# Text',
    effective_at: overrides.effective_at ?? '2026-12-12T00:00:00.000Z',
    is_active: overrides.is_active ?? true,
    requires_reacceptance: overrides.requires_reacceptance ?? true,
    created_at: overrides.created_at ?? '2026-12-12T00:00:00.000Z',
    ...overrides,
  }
}

describe('documentos legales', () => {
  it('elige la versión más reciente de cada tipo', () => {
    const oldTerms = doc({
      id: 'old-terms',
      type: 'terms',
      effective_at: '2026-01-01T00:00:00.000Z',
    })
    const newTerms = doc({
      id: 'new-terms',
      type: 'terms',
      effective_at: '2026-12-01T00:00:00.000Z',
    })
    const privacy = doc({
      id: 'privacy',
      type: 'privacy',
      effective_at: '2026-11-01T00:00:00.000Z',
    })

    expect(
      latestActiveByType([oldTerms, newTerms, privacy]).map((item) => item.id),
    ).toEqual(['new-terms', 'privacy'])
  })

  it('solo devuelve los documentos requeridos que no se han aceptado', () => {
    const terms = doc({ id: 'terms', type: 'terms' })
    const privacy = doc({ id: 'privacy', type: 'privacy' })
    expect(missingLegalDocuments([terms, privacy], new Set(['terms']))).toEqual([
      privacy,
    ])
    expect(
      missingLegalDocuments([terms, privacy], new Set(['terms', 'privacy'])),
    ).toEqual([])
  })

  it('usa la versión activa como documento vigente y cae en la primera si no hay activa', () => {
    const old = doc({
      id: 'old',
      type: 'terms',
      is_active: false,
      effective_at: '2026-01-01T00:00:00.000Z',
    })
    const current = doc({
      id: 'current',
      type: 'terms',
      is_active: true,
      effective_at: '2026-12-01T00:00:00.000Z',
    })
    expect(currentLegalDocument([old, current])?.id).toBe('current')
    expect(currentLegalDocument([old])?.id).toBe('old')
  })
})
