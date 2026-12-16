import { describe, expect, it } from 'vitest'
import { profileForFps, profileForHardware, profileForMode } from './profile'

describe('perfil de rendimiento', () => {
  it('baja el detalle con poca memoria o pocos núcleos', () => {
    expect(profileForHardware(8, 8)).toBe('high')
    expect(profileForHardware(4, 8)).toBe('medium')
    expect(profileForHardware(8, 4)).toBe('medium')
    expect(profileForHardware(2, 8)).toBe('low')
    expect(profileForHardware(8, 2)).toBe('low')
  })

  it('usa un perfil razonable cuando el navegador no informa', () => {
    expect(profileForHardware(undefined, undefined)).toBe('medium')
  })

  it('respeta la elección de la persona', () => {
    expect(profileForMode('fast', 'high')).toBe('low')
    expect(profileForMode('detailed', 'low')).toBe('high')
    expect(profileForMode('auto', 'medium')).toBe('medium')
  })

  it('clasifica la medición de FPS en el perfil automático', () => {
    expect(profileForFps(60)).toBe('high')
    expect(profileForFps(45)).toBe('high')
    expect(profileForFps(44.9)).toBe('medium')
    expect(profileForFps(28)).toBe('medium')
    expect(profileForFps(27.9)).toBe('low')
  })
})
