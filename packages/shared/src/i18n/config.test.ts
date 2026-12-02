import { describe, expect, it } from 'vitest'
import { NAMESPACES, normalizeLocale } from './config'
import { resources } from './resources'

describe('i18n', () => {
  it('normaliza los idiomas del navegador', () => {
    expect(normalizeLocale('en-US')).toBe('en')
    expect(normalizeLocale('es-MX')).toBe('es')
    expect(normalizeLocale('fr-FR')).toBe('es')
    expect(normalizeLocale(undefined)).toBe('es')
  })

  it('tiene los mismos namespaces en español e inglés', () => {
    expect(Object.keys(resources.es).sort()).toEqual(Object.keys(resources.en).sort())

    for (const namespace of NAMESPACES) {
      expect(resources.es[namespace]).toBeTruthy()
      expect(resources.en[namespace]).toBeTruthy()
    }
  })
})
