import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  clearNavigationSession,
  isValidNavigationSession,
  loadNavigationSession,
  saveNavigationSession,
  type NavigationSession,
} from './session'

const trip = {
  locations: [],
  legs: [
    {
      shape: 'abc',
      summary: { length: 1, time: 1 },
      maneuvers: [],
    },
  ],
  summary: { length: 1, time: 1 },
}

const session: NavigationSession = {
  trip,
  mode: 'walk',
  language: 'es',
  stops: [],
  createdAt: Date.now(),
}

function fakeStorage() {
  const values = new Map<string, string>()

  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value)
    },
    removeItem: (key: string) => {
      values.delete(key)
    },
    values,
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('sesión de navegación', () => {
  it('valida la forma mínima de la sesión', () => {
    expect(isValidNavigationSession(session)).toBe(true)
    expect(
      isValidNavigationSession({
        ...session,
        mode: 'truck',
        vehicleProfile: { truck: { heightM: 4.2 } },
        departAt: '2026-12-11T13:30',
      }),
    ).toBe(true)
    expect(
      isValidNavigationSession({ ...session, mode: 'ebike' }),
    ).toBe(true)
    expect(isValidNavigationSession({ ...session, mode: 'plane' })).toBe(false)
    expect(
      isValidNavigationSession({ ...session, departAt: 'mañana' }),
    ).toBe(false)
    expect(isValidNavigationSession({ ...session, createdAt: 'ayer' })).toBe(
      false,
    )
    expect(isValidNavigationSession({ ...session, trip: { legs: [] } })).toBe(
      false,
    )
  })

  it('guarda, carga y limpia la sesión', () => {
    const storage = fakeStorage()
    vi.stubGlobal('window', { sessionStorage: storage })

    saveNavigationSession(session)
    expect(loadNavigationSession()?.mode).toBe('walk')

    clearNavigationSession()
    expect(loadNavigationSession()).toBeNull()
  })

  it('conserva el perfil del camión y la hora de salida', () => {
    const storage = fakeStorage()
    vi.stubGlobal('window', { sessionStorage: storage })

    saveNavigationSession({
      ...session,
      mode: 'truck',
      vehicleProfile: {
        truck: { heightM: 4.2, weightT: 18 },
      },
      departAt: '2026-12-11T13:30',
    })

    expect(loadNavigationSession()).toMatchObject({
      mode: 'truck',
      vehicleProfile: { truck: { heightM: 4.2, weightT: 18 } },
      departAt: '2026-12-11T13:30',
    })
  })

  it('descarta una sesión caducada o corrupta', () => {
    const storage = fakeStorage()
    vi.stubGlobal('window', { sessionStorage: storage })

    storage.setItem(
      'nortia.navigation.session',
      JSON.stringify({ ...session, createdAt: 0 }),
    )
    expect(loadNavigationSession()).toBeNull()

    storage.setItem('nortia.navigation.session', '{')
    expect(loadNavigationSession()).toBeNull()
  })
})
