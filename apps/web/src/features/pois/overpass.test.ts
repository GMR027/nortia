import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  buildOverpassQuery,
  fetchPOIs,
  normalizeOverpassResponse,
  OVERPASS_ENDPOINTS,
} from './overpass'
import type { POICategory } from './types'

const categories: POICategory[] = [
  {
    slug: 'gas_station',
    name_es: 'Gasolinera',
    name_en: 'Gas station',
    icon: 'fuel',
    sort_order: 10,
    osm_tags: { amenity: ['fuel'] },
  },
  {
    slug: 'hospital',
    name_es: 'Hospital',
    name_en: 'Hospital',
    icon: 'hospital',
    sort_order: 20,
    osm_tags: { amenity: ['hospital'] },
  },
]

const bbox = [-110.4, 24.1, -110.2, 24.2] as const

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('consulta a Overpass', () => {
  it('construye las etiquetas y el recuadro en el orden correcto', () => {
    const query = buildOverpassQuery([...bbox], categories, 50)

    expect(query).toContain('nwr["amenity"="fuel"](24.1,-110.4,24.2,-110.2);')
    expect(query).toContain('nwr["amenity"="hospital"](24.1,-110.4,24.2,-110.2);')
    expect(query).toContain('out center tags 50;')
  })

  it('no repite la misma etiqueta y respeta el límite máximo', () => {
    const duplicated: POICategory[] = [
      ...categories,
      {
        ...categories[0],
        slug: 'fuel_again',
      },
    ]

    const query = buildOverpassQuery([...bbox], duplicated, 999)

    expect(query?.match(/amenity"="fuel"/g)).toHaveLength(1)
    expect(query).toContain('out center tags 500;')
  })

  it('devuelve null si no hay categorías activas', () => {
    expect(buildOverpassQuery([...bbox], [], 50)).toBeNull()
  })
})

describe('respuesta de Overpass', () => {
  it('convierte nodos y vías, descarta datos incompletos y quita duplicados', () => {
    const result = normalizeOverpassResponse(
      {
        elements: [
          {
            type: 'node',
            id: 1,
            lat: 24.14,
            lon: -110.31,
            tags: {
              amenity: 'fuel',
              name: 'Gasolinera Centro',
              'addr:street': '16 de Septiembre',
              'addr:housenumber': '120',
              'addr:city': 'La Paz',
            },
          },
          {
            type: 'node',
            id: 1,
            lat: 24.14,
            lon: -110.31,
            tags: { amenity: 'fuel', name: 'Duplicada' },
          },
          {
            type: 'way',
            id: 2,
            center: { lat: 24.15, lon: -110.3 },
            tags: { amenity: 'hospital', name: 'Hospital General' },
          },
          {
            type: 'node',
            id: 3,
            lat: 24.16,
            lon: -110.29,
            tags: { amenity: 'restaurant', name: 'No activo' },
          },
          {
            type: 'node',
            id: 4,
            tags: { amenity: 'fuel', name: 'Sin coordenadas' },
          },
        ],
      },
      categories,
      10,
    )

    expect(result).toHaveLength(2)
    expect(result[0]).toMatchObject({
      id: 'node/1',
      category: 'gas_station',
      latitude: 24.14,
      longitude: -110.31,
    })
    expect(result[1]).toMatchObject({
      id: 'way/2',
      category: 'hospital',
    })
  })

  it('aplica el límite del perfil del dispositivo', () => {
    const elements = Array.from({ length: 80 }, (_, index) => ({
      type: 'node',
      id: index + 1,
      lat: 24.1 + index * 0.0001,
      lon: -110.3,
      tags: { amenity: 'fuel' },
    }))

    expect(normalizeOverpassResponse({ elements }, categories, 50)).toHaveLength(50)
    expect(normalizeOverpassResponse({ elements }, categories, 150)).toHaveLength(80)
  })
})

describe('servidores públicos de Overpass', () => {
  it('pasa a la siguiente instancia si la primera está ocupada', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response('ocupado', {
          status: 504,
          headers: { 'content-type': 'text/html' },
        }),
      )
      .mockResolvedValueOnce(
        new Response('ocupado', {
          status: 504,
          headers: { 'content-type': 'text/html' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            elements: [
              {
                type: 'node',
                id: 9,
                lat: 24.14,
                lon: -110.31,
                tags: { amenity: 'fuel', name: 'Gasolinera de respaldo' },
              },
            ],
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          },
        ),
      )

    vi.stubGlobal('fetch', fetchMock)

    const result = await fetchPOIs(
      [...bbox],
      categories,
      new AbortController().signal,
      10,
    )

    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(result.endpoint).toBe(OVERPASS_ENDPOINTS[1])
    expect(result.pois).toHaveLength(1)
    expect(result.pois[0]?.tags.name).toBe('Gasolinera de respaldo')
  })
})
