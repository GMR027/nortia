import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  parseTravelMode,
  readTravelMode,
  TRAVEL_MODE_STORAGE_KEY,
  writeTravelMode,
} from './unit'

function fakeStorage() {
  const values = new Map<string, string>()

  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value)
    },
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('unidad seleccionada', () => {
  it('acepta solo modos activos de viaje', () => {
    expect(parseTravelMode('truck')).toBe('truck')
    expect(parseTravelMode('ebike')).toBe('ebike')
    expect(parseTravelMode('motorcycle')).toBeNull()
    expect(parseTravelMode(null)).toBeNull()
  })

  it('guarda y recupera la unidad del planificador', () => {
    const storage = fakeStorage()
    vi.stubGlobal('window', { localStorage: storage })

    expect(readTravelMode('truck')).toBe('truck')
    writeTravelMode('ebike')
    expect(storage.getItem(TRAVEL_MODE_STORAGE_KEY)).toBe('ebike')
    expect(readTravelMode('truck')).toBe('ebike')
  })
})
