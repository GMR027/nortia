import { describe, expect, it } from 'vitest'
import { formatDistance, formatDuration } from './format'

describe('formato de rutas', () => {
  it('elige metros o kilómetros según la distancia', () => {
    expect(formatDistance(0)).toEqual({ value: '0', unit: 'm' })
    expect(formatDistance(850)).toEqual({ value: '850', unit: 'm' })
    expect(formatDistance(1000)).toEqual({ value: '1', unit: 'km' })
    expect(formatDistance(4800)).toEqual({ value: '4.8', unit: 'km' })
    expect(formatDistance(12345)).toEqual({ value: '12.3', unit: 'km' })
  })

  it('convierte segundos en horas y minutos', () => {
    expect(formatDuration(0)).toEqual({ hours: 0, minutes: 0 })
    expect(formatDuration(30)).toEqual({ hours: 0, minutes: 1 })
    expect(formatDuration(90)).toEqual({ hours: 0, minutes: 2 })
    expect(formatDuration(3600)).toEqual({ hours: 1, minutes: 0 })
    expect(formatDuration(5400)).toEqual({ hours: 1, minutes: 30 })
    expect(formatDuration(7200)).toEqual({ hours: 2, minutes: 0 })
  })
})
