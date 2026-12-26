import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ACTIVE_TRAVEL_MODES,
  DEFAULT_VALHALLA_URL,
  VALHALLA_PROFILE,
  formatLocalDateTime,
  isochrone,
  optimizedRoute,
  route,
  traceRouteSurfaces,
  totalAscent,
  type ValhallaRoute,
  type ValhallaTrip,
} from './valhalla'

const center = { lat: 24.1426, lng: -110.3128 }
const malecon = { lat: 24.162, lng: -110.309 }
const airport = { lat: 24.0727, lng: -110.3625 }
const centenario = { lat: 24.12, lng: -110.32 }
const west = { lat: 24.142, lng: -110.33 }

const routeResponse: ValhallaRoute = {
  trip: {
    locations: [
      { lat: center.lat, lon: center.lng },
      { lat: malecon.lat, lon: malecon.lng },
    ],
    legs: [
      {
        shape: 'abc123',
        summary: { length: 2.938, time: 2088.298 },
      },
    ],
    summary: { length: 2.938, time: 2088.298 },
  },
}

type FetchMock = ReturnType<typeof vi.fn>

function mockFetch(payload: unknown = routeResponse, status = 200): FetchMock {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(payload),
  })

  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function requestOf(fetchMock: FetchMock) {
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]

  return {
    url,
    init,
    body: JSON.parse(String(init.body)) as Record<string, unknown>,
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('valhalla', () => {
  it('activa caminar, bici, auto, camión y ebici', () => {
    expect(ACTIVE_TRAVEL_MODES).toEqual([
      'walk',
      'bike',
      'car',
      'truck',
      'ebike',
    ])
    expect(VALHALLA_PROFILE).toEqual({
      walk: 'pedestrian',
      bike: 'bicycle',
      car: 'auto',
      truck: 'truck',
      motorcycle: 'motorcycle',
      ebike: 'bicycle',
    })
  })

  it('envía una ruta con coordenadas, idioma y unidades', async () => {
    const fetchMock = mockFetch()
    const result = await route(
      [center, { ...malecon, name: 'Malecón' }],
      'walk',
      {
        baseUrl: 'http://valhalla.local/',
        language: 'es',
        units: 'kilometers',
      },
    )

    expect(result).toEqual(routeResponse)

    const { url, body } = requestOf(fetchMock)

    expect(url).toBe('http://valhalla.local/route')
    expect(body).toMatchObject({
      costing: 'pedestrian',
      directions_options: {
        language: 'es-ES',
        units: 'kilometers',
      },
      locations: [
        { lat: center.lat, lon: center.lng },
        { lat: malecon.lat, lon: malecon.lng, name: 'Malecón' },
      ],
    })
  })

  it('usa inglés y millas cuando se piden', async () => {
    const fetchMock = mockFetch()
    await route([center, malecon], 'car', {
      language: 'en',
      units: 'miles',
    })

    const { body } = requestOf(fetchMock)

    expect(body.costing).toBe('auto')
    expect(body.directions_options).toEqual({
      language: 'en-US',
      units: 'miles',
    })
  })

  it('envía la hora local en el formato de Valhalla para el tráfico histórico', async () => {
    const fetchMock = mockFetch()
    const departure = new Date('2026-12-11T20:30:00Z')

    await route([center, malecon], 'car', { dateTime: departure })

    expect(formatLocalDateTime(departure, 'America/Mazatlan')).toBe(
      '2026-12-11T13:30',
    )
    expect(formatLocalDateTime(departure, 'America/Mexico_City')).toBe(
      '2026-12-11T14:30',
    )
    expect(requestOf(fetchMock).body.date_time).toEqual({
      type: 1,
      value: formatLocalDateTime(departure),
    })
  })

  it('permite resolver una ruta con el motor local sin llamar al servidor', async () => {
    const fetchMock = mockFetch()
    const localRouter = vi.fn(async () => routeResponse)

    const result = await route([center, malecon], 'walk', { localRouter })

    expect(result).toEqual(routeResponse)
    expect(fetchMock).not.toHaveBeenCalled()
    expect(localRouter).toHaveBeenCalledWith(
      '/route',
      expect.objectContaining({
        costing: 'pedestrian',
        locations: [
          { lat: center.lat, lon: center.lng },
          { lat: malecon.lat, lon: malecon.lng },
        ],
      }),
      expect.anything(),
    )
  })

  it('cae al servidor cuando el motor local no tiene la zona', async () => {
    const fetchMock = mockFetch()
    const localRouter = vi.fn(async () => null)

    const result = await route([center, malecon], 'walk', { localRouter })

    expect(result).toEqual(routeResponse)
    expect(localRouter).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('permite llegar a una hora y valida el formato', async () => {
    const fetchMock = mockFetch()

    await optimizedRoute([center, airport, malecon], 'car', {
      dateTime: '2026-12-11T18:00',
      dateTimeType: 2,
    })

    expect(requestOf(fetchMock).body.date_time).toEqual({
      type: 2,
      value: '2026-12-11T18:00',
    })

    const invalidFetch = mockFetch()
    await expect(
      route([center, malecon], 'car', { dateTime: 'mañana' }),
    ).rejects.toMatchObject({ code: 'invalidInput' })
    expect(invalidFetch).not.toHaveBeenCalled()
  })

  it('envía las medidas del camión al costing de Valhalla', async () => {
    const fetchMock = mockFetch()

    await route([center, malecon], 'truck', {
      costingOptions: {
        truck: {
          height: 4.2,
          weight: 18,
          width: 2.5,
          length: 10,
        },
      },
    })

    const costing = requestOf(fetchMock).body.costing_options as {
      truck?: Record<string, number>
    }

    expect(costing.truck).toEqual({
      height: 4.2,
      weight: 18,
      width: 2.5,
      length: 10,
    })
  })

  it('aplica use_hills=0 a la bici eléctrica sin perder otras opciones', async () => {
    const fetchMock = mockFetch()
    await route([center, malecon], 'ebike', {
      costingOptions: {
        bicycle: { use_roads: 0.4 },
      },
    })

    const { body } = requestOf(fetchMock)
    const costing = body.costing_options as {
      bicycle?: Record<string, unknown>
    }

    expect(body.costing).toBe('bicycle')
    expect(costing.bicycle).toMatchObject({
      use_roads: 0.4,
      use_hills: 0,
    })
  })

  it('pide carriles cuando se activa turn_lanes', async () => {
    const fetchMock = mockFetch()
    await route([center, malecon], 'car', { turnLanes: true })

    expect(requestOf(fetchMock).body.directions_options).toMatchObject({
      turn_lanes: true,
    })
  })

  it('consulta túneles y puentes sobre la geometría de la ruta', async () => {
    const fetchMock = mockFetch({
      edges: [
        {
          bridge: false,
          tunnel: true,
          begin_shape_index: 2,
          end_shape_index: 5,
          names: ['Túnel'],
        },
      ],
    })

    const result = await traceRouteSurfaces('abc123', 'car', {
      baseUrl: 'http://valhalla.local',
      timeoutMs: 2_000,
    })

    expect(result.edges?.[0]).toMatchObject({
      tunnel: true,
      begin_shape_index: 2,
      end_shape_index: 5,
    })

    const { url, body } = requestOf(fetchMock)
    expect(url).toBe('http://valhalla.local/trace_attributes')
    expect(body).toMatchObject({
      encoded_polyline: 'abc123',
      costing: 'auto',
      shape_match: 'map_snap',
      filters: {
        action: 'include',
        attributes: expect.arrayContaining([
          'edge.tunnel',
          'edge.bridge',
          'edge.lanes',
          'edge.road_class',
          'edge.speed_limit',
        ]),
      },
    })
  })

  it('rechaza una geometría vacía para trace_attributes', async () => {
    const fetchMock = mockFetch()

    await expect(traceRouteSurfaces('', 'car')).rejects.toMatchObject({
      code: 'invalidInput',
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('pide alternativas y elevación cuando se indican', async () => {
    const fetchMock = mockFetch()
    await route([center, malecon], 'car', {
      alternates: 2,
      elevationInterval: 30,
    })

    const { body } = requestOf(fetchMock)

    expect(body.alternates).toBe(2)
    expect(body.elevation_interval).toBe(30)
  })

  it('pide elevación en la ruta optimizada, pero no alternativas', async () => {
    const fetchMock = mockFetch()
    await optimizedRoute(
      [center, airport, malecon, centenario, west],
      'walk',
      { alternates: 2, elevationInterval: 30 },
    )

    const { body } = requestOf(fetchMock)

    expect(body.elevation_interval).toBe(30)
    expect(body.alternates).toBeUndefined()
  })

  it('suma solo las subidas de la elevación', () => {
    const leg = {
      shape: 'abc',
      summary: { length: 1, time: 1 },
      elevation: [10, 20, 15, 25],
    }
    const trip: ValhallaTrip = {
      locations: [],
      legs: [leg],
      summary: { length: 1, time: 1 },
    }

    expect(totalAscent(trip)).toBe(20)

    expect(
      totalAscent({
        ...trip,
        legs: [{ ...leg, elevation: undefined }],
      }),
    ).toBeNull()

    expect(
      totalAscent({
        ...trip,
        legs: [
          { ...leg, elevation: [0, 10] },
          { ...leg, elevation: [10, 25] },
        ],
      }),
    ).toBe(25)
  })

  it('calcula la ruta optimizada y conserva los índices originales', async () => {
    const optimizedResponse: ValhallaRoute = {
      trip: {
        locations: [
          { lat: center.lat, lon: center.lng, original_index: 0 },
          { lat: centenario.lat, lon: centenario.lng, original_index: 3 },
          { lat: airport.lat, lon: airport.lng, original_index: 1 },
          { lat: malecon.lat, lon: malecon.lng, original_index: 2 },
          { lat: west.lat, lon: west.lng, original_index: 4 },
        ],
        legs: [],
        summary: { length: 42.5, time: 10242.911 },
      },
    }
    const fetchMock = mockFetch(optimizedResponse)

    const result = await optimizedRoute(
      [center, airport, malecon, centenario, west],
      'car',
    )

    const { url, body } = requestOf(fetchMock)

    expect(url).toBe(`${DEFAULT_VALHALLA_URL}/optimized_route`)
    expect((body.locations as unknown[]).length).toBe(5)
    expect(result.trip.locations.map((item) => item.original_index)).toEqual([
      0, 3, 1, 2, 4,
    ])
  })

  it('pide una isocrona en polígonos y valida el tiempo', async () => {
    const fetchMock = mockFetch({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { contour: 10 },
          geometry: { type: 'Polygon', coordinates: [] },
        },
      ],
    })

    const result = await isochrone(center.lat, center.lng, 'walk', 10)
    const { url, body } = requestOf(fetchMock)

    expect(url).toBe(`${DEFAULT_VALHALLA_URL}/isochrone`)
    expect(body).toMatchObject({
      costing: 'pedestrian',
      contours: [{ time: 10, color: '1e88e5' }],
      polygons: true,
      denoise: 1,
    })
    expect(result.type).toBe('FeatureCollection')

    const invalidFetch = mockFetch()
    await expect(
      isochrone(center.lat, center.lng, 'walk', 0),
    ).rejects.toMatchObject({ code: 'invalidInput' })
    expect(invalidFetch).not.toHaveBeenCalled()
  })

  it('rechaza coordenadas inválidas antes de llamar a Valhalla', async () => {
    const fetchMock = mockFetch()

    await expect(
      route([{ lat: 200, lng: 0 }, malecon], 'walk'),
    ).rejects.toMatchObject({ code: 'invalidInput' })
    expect(fetchMock).not.toHaveBeenCalled()

    await expect(route([], 'walk')).rejects.toMatchObject({
      code: 'invalidInput',
    })
  })

  it('marca como noRoute los puntos desconectados', async () => {
    mockFetch(
      {
        error:
          'Locations are in unconnected regions. Go check/edit the map at osm.org',
      },
      400,
    )

    await expect(
      optimizedRoute([center, airport, malecon, centenario, west], 'car'),
    ).rejects.toMatchObject({
      code: 'noRoute',
      status: 400,
    })
  })

  it('marca como unavailable los fallos del servidor y de red', async () => {
    mockFetch({ error: 'boom' }, 500)
    await expect(route([center, malecon], 'walk')).rejects.toMatchObject({
      code: 'unavailable',
      status: 500,
    })

    const fetchMock = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
    vi.stubGlobal('fetch', fetchMock)
    await expect(route([center, malecon], 'walk')).rejects.toMatchObject({
      code: 'unavailable',
    })
  })

  it('convierte el tiempo agotado en un error de timeout', async () => {
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      const signal = init?.signal

      return new Promise((_resolve, reject) => {
        signal?.addEventListener('abort', () => reject(signal.reason))
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      route([center, malecon], 'walk', { timeoutMs: 20 }),
    ).rejects.toMatchObject({ code: 'timeout' })
  })
})
