import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  PARKING_MATCH_RADIUS_M,
  PARKING_STORAGE_KEY,
  clearParkingPoint,
  createParkingPoint,
  isNearParking,
  isValidParkingPoint,
  loadParkingPoint,
  saveParkingPoint,
  type ParkingPoint,
} from './parking'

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

const point: ParkingPoint = {
  latitude: 24.1426,
  longitude: -110.3128,
  accuracy: 8,
  label: 'Mall',
  createdAt: Date.UTC(2026, 0, 1, 12, 0, 0),
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('punto de parking', () => {
  it('crea puntos válidos y normaliza el texto opcional', () => {
    expect(
      createParkingPoint(
        { latitude: 24.1426, longitude: -110.3128, accuracy: 5, label: '  Plaza  ' },
        1234,
      ),
    ).toEqual({
      latitude: 24.1426,
      longitude: -110.3128,
      accuracy: 5,
      label: 'Plaza',
      createdAt: 1234,
    })

    expect(
      createParkingPoint({ latitude: 24.1426, longitude: -110.3128, label: '   ' }, 1234),
    ).toEqual({
      latitude: 24.1426,
      longitude: -110.3128,
      createdAt: 1234,
    })

    expect(createParkingPoint({ latitude: 91, longitude: 0 }, 1234)).toBeNull()
    expect(createParkingPoint({ latitude: 0, longitude: 181 }, 1234)).toBeNull()
    expect(
      createParkingPoint({ latitude: Number.NaN, longitude: 0 }, 1234),
    ).toBeNull()
  })

  it('valida la forma mínima del punto guardado', () => {
    expect(isValidParkingPoint(point)).toBe(true)
    expect(
      isValidParkingPoint({ latitude: 24, longitude: -110, createdAt: 1 }),
    ).toBe(true)
    expect(isValidParkingPoint({ ...point, latitude: '24' })).toBe(false)
    expect(isValidParkingPoint({ ...point, createdAt: 0 })).toBe(false)
    expect(isValidParkingPoint({ ...point, accuracy: -1 })).toBe(false)
    expect(isValidParkingPoint({ ...point, label: 3 })).toBe(false)
    expect(isValidParkingPoint(null)).toBe(false)
  })

  it('guarda, carga sin caducar y limpia el punto', () => {
    const storage = fakeStorage()
    vi.stubGlobal('window', { localStorage: storage })

    saveParkingPoint(point)
    expect(storage.values.get(PARKING_STORAGE_KEY)).toContain('Mall')
    expect(loadParkingPoint()).toEqual(point)

    // Un punto guardado hace días sigue disponible hasta que se quite.
    const oldPoint = { ...point, createdAt: 1 }
    saveParkingPoint(oldPoint)
    expect(loadParkingPoint()).toEqual(oldPoint)

    clearParkingPoint()
    expect(loadParkingPoint()).toBeNull()
    expect(storage.values.has(PARKING_STORAGE_KEY)).toBe(false)
  })

  it('descarta datos corruptos o inválidos al cargar', () => {
    const storage = fakeStorage()
    vi.stubGlobal('window', { localStorage: storage })

    storage.setItem(PARKING_STORAGE_KEY, '{no-json')
    expect(loadParkingPoint()).toBeNull()
    expect(storage.values.has(PARKING_STORAGE_KEY)).toBe(false)

    storage.setItem(PARKING_STORAGE_KEY, JSON.stringify({ latitude: 24 }))
    expect(loadParkingPoint()).toBeNull()
    expect(storage.values.has(PARKING_STORAGE_KEY)).toBe(false)
  })

  it('compara la cercanía con el radio configurado', () => {
    const car = { latitude: 24.1426, longitude: -110.3128 }
    const nearby = { lat: 24.1426 + 0.0002, lng: -110.3128 }
    const far = { lat: 24.15, lng: -110.3128 }

    expect(isNearParking(car, nearby)).toBe(true)
    expect(isNearParking(car, far)).toBe(false)
    expect(isNearParking(car, far, 10_000)).toBe(true)
    expect(PARKING_MATCH_RADIUS_M).toBeGreaterThan(25)
  })

  it('tolera que el navegador bloquee el almacenamiento', () => {
    const brokenStorage = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
      removeItem: () => {
        throw new Error('blocked')
      },
    }
    vi.stubGlobal('window', { localStorage: brokenStorage })

    expect(() => saveParkingPoint(point)).not.toThrow()
    expect(loadParkingPoint()).toBeNull()
    expect(() => clearParkingPoint()).not.toThrow()
  })
})
