import { describe, expect, it } from 'vitest'
import { compareVersions, isVersionBelow } from './version'

describe('comparación de versiones', () => {
  it('compara partes numéricas, no texto', () => {
    expect(compareVersions('0.10.0', '0.9.9')).toBe(1)
    expect(compareVersions('0.9.9', '0.10.0')).toBe(-1)
    expect(compareVersions('1.0.0', '1.0.0')).toBe(0)
  })

  it('completa las partes que faltan con cero', () => {
    expect(compareVersions('1.0', '1.0.0')).toBe(0)
    expect(compareVersions('1.0.1', '1.0')).toBe(1)
  })

  it('trata una beta como anterior a la versión final', () => {
    expect(compareVersions('1.0.0-beta', '1.0.0')).toBe(-1)
    expect(compareVersions('1.0.0', '1.0.0-beta')).toBe(1)
  })

  it('indica correctamente si hace falta actualizar', () => {
    expect(isVersionBelow('0.1.0', '0.2.0')).toBe(true)
    expect(isVersionBelow('0.2.0', '0.2.0')).toBe(false)
    expect(isVersionBelow('0.3.0', '0.2.0')).toBe(false)
  })
})
