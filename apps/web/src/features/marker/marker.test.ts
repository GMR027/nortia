import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  cacheMarkerBlob,
  deleteMarkerBlob,
  markerSettingsStorageKey,
  readCachedMarkerSettings,
  readMarkerBlob,
  writeCachedMarkerSettings,
} from './cache'
import {
  DEFAULT_MARKER_SETTINGS,
  markerHasCustomImage,
  markerIsImageAllowed,
  parseMarkerSettings,
} from './types'

const idbValues = new Map<string, unknown>()

vi.mock('idb-keyval', () => ({
  get: vi.fn(async (key: string) => idbValues.get(key)),
  set: vi.fn(async (key: string, value: unknown) => {
    idbValues.set(key, value)
  }),
  del: vi.fn(async (key: string) => {
    idbValues.delete(key)
  }),
}))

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
  }
}

afterEach(() => {
  idbValues.clear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('ajustes del marcador', () => {
  it('usa los valores de fábrica y limpia los inválidos', () => {
    expect(parseMarkerSettings(null)).toEqual(DEFAULT_MARKER_SETTINGS)
    expect(
      parseMarkerSettings({
        preset: 'nave',
        anchor: 'lado',
        scale: 9,
        rotation: 'sí',
        customPath: '',
      }),
    ).toEqual({
      ...DEFAULT_MARKER_SETTINGS,
      scale: 2,
    })
    expect(
      parseMarkerSettings({ scale: 0.42 }).scale,
    ).toBe(0.5)
  })

  it('conserva presets, ancla, escala y ruta personalizada', () => {
    expect(
      parseMarkerSettings({
        preset: 'custom_png',
        anchor: 'bottom',
        scale: 0.62,
        rotation: false,
        customPath: '  usuario/marcador.png  ',
      }),
    ).toEqual({
      preset: 'custom_png',
      anchor: 'bottom',
      scale: 0.6,
      rotation: false,
      customPath: 'usuario/marcador.png',
    })
  })

  it('acepta los presets de autos recortados', () => {
    for (const preset of [
      'car_top',
      'suv_top',
      'car_blue_coupe',
      'car_red_coupe',
      'suv_blue',
      'bike_top',
      'bike_basket',
      'bike_green',
      'bike_black',
      'moto_top',
      'moto_white',
      'scooter_yellow',
      'scooter_blue',
    ]) {
      expect(parseMarkerSettings({ preset }).preset).toBe(preset)
    }
  })

  it('identifica el PNG personalizado y los tipos permitidos', () => {
    expect(markerHasCustomImage(DEFAULT_MARKER_SETTINGS)).toBe(false)
    expect(
      markerHasCustomImage({
        ...DEFAULT_MARKER_SETTINGS,
        preset: 'custom_png',
        customPath: 'usuario/marcador.png',
      }),
    ).toBe(true)
    expect(markerIsImageAllowed('image/png')).toBe(true)
    expect(markerIsImageAllowed('image/webp')).toBe(true)
    expect(markerIsImageAllowed('image/jpeg')).toBe(false)
  })

  it('guarda y recupera los ajustes de localStorage', () => {
    const storage = fakeStorage()
    vi.stubGlobal('window', { localStorage: storage })

    writeCachedMarkerSettings('usuario-1', {
      ...DEFAULT_MARKER_SETTINGS,
      preset: 'car_top',
      scale: 1.2,
    })

    expect(storage.getItem(markerSettingsStorageKey('usuario-1'))).not.toBeNull()
    expect(readCachedMarkerSettings('usuario-1')).toMatchObject({
      preset: 'car_top',
      scale: 1.2,
    })
    expect(readCachedMarkerSettings('otro')).toEqual(DEFAULT_MARKER_SETTINGS)
  })

  it('cachea y borra el Blob del marcador', async () => {
    const blob = new Blob(['png'], { type: 'image/png' })

    await cacheMarkerBlob('usuario-1', 'usuario-1/marcador.png', blob)
    expect(await readMarkerBlob('usuario-1', 'usuario-1/marcador.png')).toBe(
      blob,
    )

    await deleteMarkerBlob('usuario-1', 'usuario-1/marcador.png')
    expect(await readMarkerBlob('usuario-1', 'usuario-1/marcador.png')).toBeNull()
  })
})
