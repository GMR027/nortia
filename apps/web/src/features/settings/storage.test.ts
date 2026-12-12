import { describe, expect, it } from 'vitest'
import { buildStorageUsage, parseQuotaMb } from './storage'

const MB = 1024 * 1024

describe('almacenamiento', () => {
  it('suma fotos y descargas y calcula el espacio restante', () => {
    const usage = buildStorageUsage(2 * MB, 3 * MB, 500 * MB)

    expect(usage.totalBytes).toBe(5 * MB)
    expect(usage.remainingBytes).toBe(495 * MB)
    expect(usage.percent).toBeCloseTo(1)
  })

  it('nunca pasa del 100 % ni devuelve espacio negativo', () => {
    const usage = buildStorageUsage(400 * MB, 300 * MB, 500 * MB)

    expect(usage.percent).toBe(100)
    expect(usage.remainingBytes).toBe(0)
  })

  it('ignora valores negativos o no numéricos', () => {
    const usage = buildStorageUsage(-10, Number.NaN, 500 * MB)
    expect(usage.totalBytes).toBe(0)
  })

  it('lee la cuota desde jsonb de forma segura', () => {
    expect(parseQuotaMb(500)).toBe(500)
    expect(parseQuotaMb('2048')).toBe(2048)
    expect(parseQuotaMb(0)).toBeNull()
    expect(parseQuotaMb('mucho')).toBeNull()
    expect(parseQuotaMb(null)).toBeNull()
  })
})
