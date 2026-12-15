import { describe, expect, it } from 'vitest'
import {
  immersive3DAvailability,
  isImmersive3DActive,
} from './immersive3d'

describe('mapa 3D inmersivo', () => {
  it('solo está disponible con WebGL y perfil de rendimiento alto', () => {
    expect(
      immersive3DAvailability({ profile: 'high', webgl: true }),
    ).toEqual({ available: true, reason: null })
  })

  it('explica por qué no está disponible en equipos limitados', () => {
    expect(
      immersive3DAvailability({ profile: 'medium', webgl: true }),
    ).toEqual({ available: false, reason: 'performance' })
    expect(
      immersive3DAvailability({ profile: 'low', webgl: true }),
    ).toEqual({ available: false, reason: 'performance' })
    expect(
      immersive3DAvailability({ profile: 'high', webgl: false }),
    ).toEqual({ available: false, reason: 'webgl' })
  })

  it('no activa la preferencia guardada si el equipo no puede', () => {
    const available = immersive3DAvailability({
      profile: 'high',
      webgl: true,
    })
    const unavailable = immersive3DAvailability({
      profile: 'medium',
      webgl: true,
    })

    expect(isImmersive3DActive(true, available)).toBe(true)
    expect(isImmersive3DActive(false, available)).toBe(false)
    expect(isImmersive3DActive(true, unavailable)).toBe(false)
  })
})
