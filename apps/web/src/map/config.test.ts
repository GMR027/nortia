import { describe, expect, it } from 'vitest'
import { INITIAL_VIEW } from './config'

describe('configuración del mapa', () => {
  it('centra el mapa en La Paz, BCS', () => {
    expect(INITIAL_VIEW.city).toContain('La Paz')
    expect(INITIAL_VIEW.center).toEqual([-110.3128, 24.1426])
  })
})
