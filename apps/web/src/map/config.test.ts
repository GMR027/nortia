import { describe, expect, it } from 'vitest'
import { EMPTY_STYLE, INITIAL_VIEW } from './config'

describe('configuración del mapa', () => {
  it('usa un estilo válido y sin fuentes externas', () => {
    expect(EMPTY_STYLE.version).toBe(8)
    expect(EMPTY_STYLE.sources).toEqual({})
    expect(EMPTY_STYLE.layers).toHaveLength(1)
  })

  it('centra el mapa en La Paz, BCS', () => {
    expect(INITIAL_VIEW.city).toContain('La Paz')
    expect(INITIAL_VIEW.center).toEqual([-110.3128, 24.1426])
  })
})
