import { describe, expect, it } from 'vitest'
import { INITIAL_CITY } from './index'

describe('INITIAL_CITY', () => {
  it('apunta a La Paz, Baja California Sur', () => {
    expect(INITIAL_CITY.name).toBe('La Paz')
    expect(INITIAL_CITY.state).toBe('Baja California Sur')
    expect(INITIAL_CITY.countryCode).toBe('MX')
  })

  it('tiene coordenadas dentro del planeta', () => {
    expect(INITIAL_CITY.center.lat).toBeGreaterThan(-90)
    expect(INITIAL_CITY.center.lat).toBeLessThan(90)
    expect(INITIAL_CITY.center.lng).toBeGreaterThan(-180)
    expect(INITIAL_CITY.center.lng).toBeLessThan(180)
  })
})
