import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  GeocodeError,
  areaFromAddress,
  resetNominatimCache,
  reversePlace,
  searchPlaces,
} from './nominatim'

const laPaz = {
  place_id: 312065080,
  lat: '24.1619948',
  lon: '-110.3158532',
  name: 'La Paz',
  display_name: 'La Paz, Municipio de La Paz, Baja California Sur, México',
  type: 'city',
  address: {
    city: 'La Paz',
    state: 'Baja California Sur',
    country: 'México',
  },
}

function mockFetch(payload: unknown, status = 200) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

beforeEach(() => {
  resetNominatimCache()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('Nominatim', () => {
  it('no busca si la consulta es demasiado corta', async () => {
    const fetchMock = mockFetch([])
    const results = await searchPlaces('La', { language: 'es' })

    expect(results).toEqual([])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('construye la petición y normaliza los resultados', async () => {
    const fetchMock = mockFetch([
      laPaz,
      { ...laPaz, place_id: 2, lat: 'no-es-un-numero' },
    ])

    const results = await searchPlaces('La Paz', {
      language: 'es',
      viewbox: [-110.5, 24.4, -110.1, 24],
    })

    expect(results).toHaveLength(1)
    expect(results[0]).toMatchObject({
      id: '312065080',
      label: 'La Paz',
      detail: 'La Paz, Baja California Sur, México',
      lat: 24.1619948,
      lng: -110.3158532,
      type: 'city',
      area: { city: 'La Paz', state: 'Baja California Sur' },
    })

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]

    expect(url).toContain('https://nominatim.openstreetmap.org/search?')
    expect(url).toContain('q=La+Paz')
    expect(url).toContain('format=jsonv2')
    expect(url).toContain('addressdetails=1')
    expect(url).toContain('limit=5')
    expect(url).toContain('accept-language=es')
    expect(url).toContain('viewbox=-110.5%2C24.4%2C-110.1%2C24')
    expect(init.headers).toEqual({ Accept: 'application/json' })
  })

  it('usa la caché y no repite la petición', async () => {
    const fetchMock = mockFetch([laPaz])

    await searchPlaces('La Paz', { language: 'es' })
    await searchPlaces('La Paz', { language: 'es' })

    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('convierte una coordenada del mapa en un lugar', async () => {
    const fetchMock = mockFetch({
      ...laPaz,
      place_id: 99,
      name: 'Malecón',
      display_name: 'Malecón, La Paz, Baja California Sur, México',
    })

    const result = await reversePlace(24.162, -110.309, {
      language: 'es',
    })

    expect(result).toMatchObject({
      id: '99',
      label: 'Malecón',
      detail: 'La Paz, Baja California Sur, México',
      area: { city: 'La Paz', state: 'Baja California Sur' },
    })

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]

    expect(url).toContain('https://nominatim.openstreetmap.org/reverse?')
    expect(url).toContain('lat=24.162')
    expect(url).toContain('lon=-110.309')
    expect(url).toContain('format=jsonv2')
    expect(url).toContain('addressdetails=1')
    expect(url).toContain('accept-language=es')
    expect(init.headers).toEqual({ Accept: 'application/json' })
  })

  it('marca el límite de peticiones con 429', async () => {
    mockFetch({ error: 'rate limited' }, 429)

    await expect(
      searchPlaces('La Paz', { language: 'es' }),
    ).rejects.toMatchObject({
      code: 'rateLimited',
    })
  })

  it('convierte los fallos de red en unavailable', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      searchPlaces('La Paz', { language: 'es' }),
    ).rejects.toMatchObject({
      code: 'unavailable',
    })

    resetNominatimCache()

    await expect(
      searchPlaces('La Paz', { language: 'es' }),
    ).rejects.toBeInstanceOf(GeocodeError)
  })
})

describe('área de un lugar', () => {
  it('usa la ciudad y el estado cuando existen', () => {
    expect(
      areaFromAddress({
        city: 'La Paz',
        state: 'Baja California Sur',
        country: 'México',
      }),
    ).toEqual({ city: 'La Paz', state: 'Baja California Sur' })
  })

  it('cae al municipio o pueblo si no hay ciudad', () => {
    expect(
      areaFromAddress({ town: 'Todos Santos', state: 'Baja California Sur' }),
    ).toEqual({ city: 'Todos Santos', state: 'Baja California Sur' })
    expect(
      areaFromAddress({ municipality: 'Los Cabos', state: 'Baja California Sur' }),
    ).toEqual({ city: 'Los Cabos', state: 'Baja California Sur' })
  })

  it('no repite la región cuando ciudad y estado se llaman igual', () => {
    expect(
      areaFromAddress({
        city: 'Ciudad de México',
        state: 'Ciudad de México',
      }),
    ).toEqual({ city: 'Ciudad de México' })
  })

  it('omite el estado si solo hay región o devuelve undefined sin datos', () => {
    expect(areaFromAddress({ state: 'Jalisco' })).toEqual({ city: 'Jalisco' })
    expect(areaFromAddress({ country: 'México' })).toBeUndefined()
    expect(areaFromAddress(undefined)).toBeUndefined()
  })
})
