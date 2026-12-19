import { describe, expect, it } from 'vitest'
import { formatMapArea } from './mapArea'

describe('área visible del mapa', () => {
  it('usa Nortia como texto de respaldo', () => {
    expect(formatMapArea(null)).toBe('Nortia')
    expect(formatMapArea(undefined)).toBe('Nortia')
  })

  it('junta ciudad y estado cuando existen', () => {
    expect(
      formatMapArea({ city: 'Guadalajara', state: 'Jalisco' }),
    ).toBe('Guadalajara, Jalisco')
  })

  it('muestra solo la ciudad cuando no hay estado', () => {
    expect(formatMapArea({ city: 'Ciudad de México' })).toBe('Ciudad de México')
  })
})
