import { describe, expect, it } from 'vitest'
import {
  DEFAULT_VALHALLA_URL,
  isochrone,
  optimizedRoute,
  route,
  totalAscent,
  traceRouteSurfaces,
} from './valhalla'

const runtimeEnv = (
  globalThis as {
    process?: { env?: Record<string, string | undefined> }
  }
).process?.env
const liveUrl = runtimeEnv?.VALHALLA_URL?.trim()
const baseUrl = liveUrl || DEFAULT_VALHALLA_URL
const describeLive = liveUrl ? describe : describe.skip

const center = { lat: 24.1426, lng: -110.3128 }
const malecon = { lat: 24.162, lng: -110.309 }
const airport = { lat: 24.0727, lng: -110.3625 }
const centenario = { lat: 24.12, lng: -110.32 }
const west = { lat: 24.142, lng: -110.33 }

describeLive('valhalla en vivo', () => {
  it(
    'responde a los cinco modos activos',
    async () => {
      for (const mode of ['walk', 'bike', 'car', 'truck', 'ebike'] as const) {
        const result = await route([center, malecon], mode, {
          baseUrl,
          timeoutMs: 60_000,
          ...(mode === 'truck'
            ? {
                costingOptions: {
                  truck: {
                    height: 4.2,
                    weight: 18,
                    width: 2.5,
                    length: 10,
                  },
                },
              }
            : {}),
          ...(mode === 'ebike'
            ? { costingOptions: { bicycle: { use_hills: 0 } } }
            : {}),
        })

        expect(result.trip.legs.length).toBeGreaterThan(0)
        expect(result.trip.summary.length).toBeGreaterThan(0)
        expect(result.trip.summary.time).toBeGreaterThan(0)
        expect(result.trip.legs[0]?.shape.length).toBeGreaterThan(0)
      }
    },
    90_000,
  )

  it(
    'devuelve desnivel positivo en caminar y bici',
    async () => {
      for (const mode of ['walk', 'bike'] as const) {
        const result = await route([center, malecon], mode, {
          baseUrl,
          elevationInterval: 30,
          timeoutMs: 60_000,
        })

        expect(totalAscent(result.trip)).toBeGreaterThan(0)
      }
    },
    90_000,
  )

  it(
    'reordena tres paradas y mantiene fijos el origen y el destino',
    async () => {
      const points = [center, airport, malecon, centenario, west]
      const result = await optimizedRoute(points, 'car', {
        baseUrl,
        timeoutMs: 90_000,
      })

      const order = result.trip.locations.map((item) => item.original_index)

      expect(result.trip.locations).toHaveLength(5)
      expect(order[0]).toBe(0)
      expect(order.at(-1)).toBe(4)
      expect([...order].sort((a, b) => Number(a) - Number(b))).toEqual([
        0, 1, 2, 3, 4,
      ])
      // La entrada va en zigzag; el optimizador debe cambiar el orden intermedio.
      expect(order.slice(1, 4)).not.toEqual([1, 2, 3])
      expect(result.trip.summary.length).toBeGreaterThan(0)
    },
    120_000,
  )

  it(
    'traza túneles y puentes sobre una ruta real',
    async () => {
      const result = await route([center, malecon], 'car', {
        baseUrl,
        timeoutMs: 60_000,
      })
      const trace = await traceRouteSurfaces(result.trip.legs[0].shape, 'car', {
        baseUrl,
        timeoutMs: 60_000,
      })

      expect(Array.isArray(trace.edges)).toBe(true)
      expect(trace.edges?.length ?? 0).toBeGreaterThan(0)
      expect(trace.edges?.[0]).toHaveProperty('begin_shape_index')
      expect(trace.edges?.[0]).toHaveProperty('end_shape_index')
    },
    120_000,
  )

  it(
    'devuelve una isocrona en GeoJSON',
    async () => {
      const result = await isochrone(center.lat, center.lng, 'walk', 10, {
        baseUrl,
        timeoutMs: 60_000,
      })

      expect(result.type).toBe('FeatureCollection')
      expect(result.features.length).toBeGreaterThan(0)
      expect(['Polygon', 'MultiPolygon']).toContain(
        result.features[0]?.geometry.type,
      )
    },
    90_000,
  )
})
