import { describe, expect, it } from 'vitest'
import {
  SUPPORT_CATEGORIES,
  formatTicketNumber,
  supportStatusTone,
} from './types'

describe('soporte', () => {
  it('formatea el número de ticket con seis dígitos', () => {
    expect(formatTicketNumber(1)).toBe('#000001')
    expect(formatTicketNumber(123456)).toBe('#123456')
  })

  it('incluye las categorías nuevas y traduce los estados a tonos', () => {
    expect(SUPPORT_CATEGORIES).toContain('bug')
    expect(SUPPORT_CATEGORIES).toContain('feature')
    expect(supportStatusTone('open')).toBe('warning')
    expect(supportStatusTone('in_progress')).toBe('accent')
    expect(supportStatusTone('resolved')).toBe('success')
    expect(supportStatusTone('closed')).toBe('neutral')
  })
})
