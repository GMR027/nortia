import { describe, expect, it } from 'vitest'
import type { ValhallaTrip } from '@nortia/shared'
import { distanceMeters, projectOnSegment, type LngLat } from './geo'
import {
  buildCorridorSegments,
  buildRouteCorridor,
  clipShapesToDistance,
  lanesForRoadClass,
  parseLaneCount,
} from './routeCorridor'

const START: LngLat = [-110.3128, 24.1426]

function northLine(meters: number, segments = 5): LngLat[] {
  const degrees = meters / 111_195
  return Array.from({ length: segments + 1 }, (_, index) => [
    START[0],
    START[1] + (degrees * index) / segments,
  ])
}

/** Codifica una polilínea de Valhalla (precisión 6, orden lat/lng). */
function encodeValue(value: number): string {
  let next = value < 0 ? ~(value << 1) : value << 1
  let output = ''

  while (next >= 0x20) {
    output += String.fromCharCode((0x20 | (next & 0x1f)) + 63)
    next >>= 5
  }

  return output + String.fromCharCode(next + 63)
}

function encodePolyline6(points: LngLat[]): string {
  let lastLat = 0
  let lastLng = 0
  let output = ''

  for (const [lng, lat] of points) {
    const latE6 = Math.round(lat * 1_000_000)
    const lngE6 = Math.round(lng * 1_000_000)
    output += encodeValue(latE6 - lastLat)
    output += encodeValue(lngE6 - lastLng)
    lastLat = latE6
    lastLng = lngE6
  }

  return output
}

describe('corredor vial 3D', () => {
  it('corta las polilíneas a la distancia máxima', () => {
    const line = northLine(500, 10)
    const clipped = clipShapesToDistance([line], 200)
    expect(clipped).toHaveLength(1)
    const length = clipped[0].slice(1).reduce(
      (total, point, index) =>
        total +
        distanceMeters(
          { lng: clipped[0][index][0], lat: clipped[0][index][1] },
          { lng: point[0], lat: point[1] },
        ),
      0,
    )
    expect(length).toBeGreaterThan(195)
    expect(length).toBeLessThan(205)
    expect(clipShapesToDistance([line], 0)).toEqual([])
    expect(clipShapesToDistance([], 100)).toEqual([])
  })

  it('genera una calzada delgada con solo líneas laterales', () => {
    const corridor = buildRouteCorridor(
      [{ coordinates: northLine(220, 8) }],
      { roadWidthMeters: 4.4 },
    )

    // La calzada se compone de rectángulos y discos sin huecos en los giros.
    expect(corridor.deck.features.length).toBeGreaterThan(1)
    for (const deck of corridor.deck.features) {
      const ring = deck.geometry.coordinates[0]
      expect(ring.length).toBeGreaterThan(3)
      expect(ring[0]).toEqual(ring[ring.length - 1])
    }

    const markings = corridor.markings.features
    const edges = markings.filter(
      (feature) => feature.properties.kind === 'edge',
    )
    expect(edges.length).toBeGreaterThanOrEqual(2)
    expect(markings.every((feature) => feature.properties.kind === 'edge')).toBe(true)
    for (const marking of markings) {
      expect(marking.geometry.coordinates.length).toBeGreaterThanOrEqual(2)
    }

    expect(corridor.trees.features.length).toBeGreaterThan(0)
    expect(
      corridor.trees.features.some(
        (feature) => feature.properties.kind === 'canopy',
      ),
    ).toBe(true)
    expect(
      corridor.trees.features.some(
        (feature) => feature.properties.kind === 'trunk',
      ),
    ).toBe(true)
    const treeRing = corridor.trees.features[0].geometry.coordinates[0]
    expect(treeRing[0]).toEqual(treeRing[treeRing.length - 1])
  })

  it('lee carriles reales y usa la jerarquía vial como respaldo', () => {
    expect(parseLaneCount(2)).toBe(2)
    expect(parseLaneCount('3')).toBe(3)
    expect(parseLaneCount('2;3')).toBe(2)
    expect(parseLaneCount(null)).toBeNull()
    expect(parseLaneCount('muchos')).toBeNull()

    expect(lanesForRoadClass('primary')).toBe(4)
    expect(lanesForRoadClass('motorway_link')).toBe(4)
    expect(lanesForRoadClass('secondary')).toBe(3)
    expect(lanesForRoadClass('residential')).toBe(3)
    expect(lanesForRoadClass('unknown')).toBeNull()
  })

  it('mantiene la calzada delgada y solo dibuja los bordes', () => {
    const first = northLine(80, 4)
    const degrees = 80 / 111_195
    const second = northLine(80, 4).map(
      ([lng, lat]) => [lng, lat + degrees] as LngLat,
    )
    const corridor = buildRouteCorridor(
      [
        { coordinates: first, lanes: 2 },
        { coordinates: second, lanes: 5 },
      ],
      { maxDistanceMeters: 160, roadWidthMeters: 4.4 },
    )

    const edges = corridor.markings.features.filter(
      (feature) => feature.properties.kind === 'edge',
    )
    expect(edges.length).toBeGreaterThanOrEqual(2)
    expect(
      corridor.markings.features.every(
        (feature) => feature.properties.kind === 'edge',
      ),
    ).toBe(true)

    const centerOf = (feature: (typeof edges)[number]) => {
      const points = feature.geometry.coordinates
      const sum = points.reduce(
        (total, point) => ({
          lng: total.lng + point[0] / points.length,
          lat: total.lat + point[1] / points.length,
        }),
        { lng: 0, lat: 0 },
      )
      return sum
    }

    const pairWidths: number[] = []
    for (let index = 0; index + 1 < edges.length; index += 2) {
      pairWidths.push(
        distanceMeters(centerOf(edges[index]), centerOf(edges[index + 1])),
      )
    }

    for (const width of pairWidths) {
      expect(width).toBeGreaterThan(3.5)
      expect(width).toBeLessThan(5)
    }
  })

  it('redondea los giros y no deja árboles sobre la calzada', () => {
    const first = northLine(70, 4)
    const corner = first[first.length - 1]
    const second: LngLat[] = Array.from({ length: 5 }, (_, index) => [
      corner[0] + (index + 1) * 0.0003,
      corner[1],
    ])
    const corridor = buildRouteCorridor(
      [
        { coordinates: first, lanes: 4 },
        { coordinates: [corner, ...second], lanes: 4 },
      ],
      { treeSpacingMeters: 12 },
    )

    expect(corridor.deck.features.length).toBeGreaterThanOrEqual(1)
    expect(corridor.trees.features.length).toBeGreaterThan(0)

    const lines = [first, [corner, ...second]]
    for (const tree of corridor.trees.features) {
      const ring = tree.geometry.coordinates[0]
      const center = ring
        .slice(0, -1)
        .reduce(
          (sum, point) => ({
            lng: sum.lng + point[0] / (ring.length - 1),
            lat: sum.lat + point[1] / (ring.length - 1),
          }),
          { lng: 0, lat: 0 },
        )

      let nearest = Infinity
      for (const line of lines) {
        for (let index = 0; index < line.length - 1; index += 1) {
          const projection = projectOnSegment(
            center,
            { lng: line[index][0], lat: line[index][1] },
            { lng: line[index + 1][0], lat: line[index + 1][1] },
          )
          nearest = Math.min(nearest, projection.distance)
        }
      }

      // Calzada delgada de 4.4 m: ningún árbol dentro de la vía.
      expect(nearest).toBeGreaterThan(3)
    }
  })

  it('construye tramos con atributos reales desde Valhalla', () => {
    const points = northLine(600, 10)
    const trip: ValhallaTrip = {
      locations: [
        { lat: points[0][1], lon: points[0][0] },
        { lat: points[points.length - 1][1], lon: points[points.length - 1][0] },
      ],
      summary: { length: 0.6, time: 60 },
      legs: [
        {
          shape: encodePolyline6(points),
          summary: { length: 0.6, time: 60 },
        },
      ],
    }

    const segments = buildCorridorSegments(trip, 0, [
      [
        {
          begin_shape_index: 0,
          end_shape_index: 4,
          lanes: null,
          road_class: 'primary',
        },
        {
          begin_shape_index: 4,
          end_shape_index: 8,
          lanes: 2,
          road_class: 'secondary',
        },
        {
          begin_shape_index: 8,
          end_shape_index: 10,
          lanes: null,
          road_class: 'residential',
          bridge: true,
        },
      ],
    ])

    expect(segments.length).toBe(3)
    expect(segments[0].roadClass).toBe('primary')
    expect(segments[0].startDistance).toBeCloseTo(0, 1)
    expect(segments[1].lanes).toBe(2)
    expect(segments[2].bridge).toBe(true)
    expect(segments[2].coordinates.length).toBeGreaterThanOrEqual(2)
    expect(segments[1].startDistance ?? 0).toBeGreaterThan(100)

    // Al avanzar, los primeros tramos quedan recortados o fuera.
    const advanced = buildCorridorSegments(trip, 0.6, [
      [
        {
          begin_shape_index: 0,
          end_shape_index: 5,
          lanes: null,
          road_class: 'primary',
        },
        {
          begin_shape_index: 5,
          end_shape_index: 10,
          lanes: 4,
          road_class: 'primary',
        },
      ],
    ])
    expect(advanced.length).toBeGreaterThan(0)
    expect(advanced.every((segment) => segment.lanes === 4)).toBe(true)
    expect(advanced[0].startDistance ?? 0).toBeGreaterThan(300)
  })

  it('usa la ruta completa como respaldo si no hay aristas', () => {
    const points = northLine(300, 4)
    const trip: ValhallaTrip = {
      locations: [
        { lat: points[0][1], lon: points[0][0] },
        { lat: points[points.length - 1][1], lon: points[points.length - 1][0] },
      ],
      summary: { length: 0.3, time: 30 },
      legs: [
        { shape: encodePolyline6(points), summary: { length: 0.3, time: 30 } },
      ],
    }

    const segments = buildCorridorSegments(trip, 0, [])
    expect(segments).toHaveLength(1)
    expect(segments[0].lanes).toBeNull()
    expect(segments[0].roadClass).toBeNull()
  })

  it('devuelve colecciones vacías si no hay geometría', () => {
    const corridor = buildRouteCorridor([])
    expect(corridor.deck.features).toEqual([])
    expect(corridor.markings.features).toEqual([])
    expect(corridor.trees.features).toEqual([])
  })
})
