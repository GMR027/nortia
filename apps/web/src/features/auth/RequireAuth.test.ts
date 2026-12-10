import { describe, expect, it } from 'vitest'
import { authGuardRedirect } from './RequireAuth'

describe('protección de páginas privadas', () => {
  it('manda a entrar cuando no hay sesión', () => {
    expect(
      authGuardRedirect({
        hasSession: false,
        isVerified: false,
        pathname: '/places',
      }),
    ).toEqual({
      to: '/login',
      state: { from: '/places' },
    })
  })

  it('manda a verificar cuando la cuenta no está confirmada', () => {
    expect(
      authGuardRedirect({
        hasSession: true,
        isVerified: false,
        pathname: '/places',
      }),
    ).toEqual({ to: '/verify' })
  })

  it('deja pasar a una cuenta verificada', () => {
    expect(
      authGuardRedirect({
        hasSession: true,
        isVerified: true,
        pathname: '/places',
      }),
    ).toBeNull()
  })
})
