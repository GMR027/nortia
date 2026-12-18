import { describe, expect, it } from 'vitest'
import { isNightHour, resolveMapStyle } from './mapStyleSchedule'

function at(hour: number, minute = 0): Date {
  return new Date(2026, 11, 17, hour, minute, 0)
}

describe('estilo automático de día y noche', () => {
  it('usa Nortia Design durante el día', () => {
    expect(resolveMapStyle('auto', at(6))).toBe('mercedes')
    expect(resolveMapStyle('auto', at(12, 30))).toBe('mercedes')
    expect(resolveMapStyle('auto', at(17, 59))).toBe('mercedes')
    expect(isNightHour(at(12))).toBe(false)
  })

  it('usa Noche por la tarde/noche hasta la mañana', () => {
    expect(resolveMapStyle('auto', at(18))).toBe('dark')
    expect(resolveMapStyle('auto', at(21, 15))).toBe('dark')
    expect(resolveMapStyle('auto', at(23, 59))).toBe('dark')
    expect(resolveMapStyle('auto', at(0))).toBe('dark')
    expect(resolveMapStyle('auto', at(5, 59))).toBe('dark')
    expect(isNightHour(at(20))).toBe(true)
  })

  it('respeta los estilos manuales y satélite a cualquier hora', () => {
    for (const hour of [3, 12, 20]) {
      expect(resolveMapStyle('mercedes', at(hour))).toBe('mercedes')
      expect(resolveMapStyle('dark', at(hour))).toBe('dark')
      expect(resolveMapStyle('satellite', at(hour))).toBe('satellite')
    }
  })
})
