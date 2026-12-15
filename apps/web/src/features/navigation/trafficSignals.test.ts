import { describe, expect, it } from 'vitest'
import {
  buildTrafficSignalQuery,
  filterSignalsNearSegments,
  parseTrafficSignalsResponse,
  quantizeBBox,
  trafficSignalBBoxForSegments,
} from './trafficSignals'

const START: [number, number] = [-110.3128, 24.1426]

function northLine(meters: number, segments = 4): Array<[number, number]> {
  const degrees = meters / 111_195
  return Array.from({ length: segments + 1 }, (_, index) => [
    START[0],
    START[1] + (degrees * index) / segments,
  ])
}

describe('semáforos OSM', () => {
  it('construye la consulta de nodos traffic_signals', () => {
    const query = buildTrafficSignalQuery([-110.32, 24.14, -110.3, 24.16])
    expect(query).toContain('["highway"="traffic_signals"]')
    expect(query).toContain('["crossing"="traffic_signals"]')
    expect(query).toContain('["traffic_signals"="yes"]')
    expect(query).toContain('24.14,-110.32,24.16,-110.3')
  })

  it('normaliza la respuesta y descarta nodos inválidos', () => {
    const signals = parseTrafficSignalsResponse({
      elements: [
        { type: 'node', id: 1, lat: 24.15, lon: -110.31 },
        { type: 'node', id: 1, lat: 24.15, lon: -110.31 },
        { type: 'way', id: 2, lat: 24.15, lon: -110.31 },
        { type: 'node', id: 3, lat: 'mal', lon: -110.31 },
        { type: 'node', id: 4, lat: 95, lon: -110.31 },
        { type: 'node', id: 5, lat: 24.16, lon: -110.3 },
      ],
    })
    expect(signals).toEqual([
      { id: 'node/1', lng: -110.31, lat: 24.15 },
      { id: 'node/5', lng: -110.3, lat: 24.16 },
    ])
    expect(parseTrafficSignalsResponse(null)).toEqual([])
  })

  it('calcula y cuantiza el recuadro del corredor próximo', () => {
    const bbox = trafficSignalBBoxForSegments(
      [{ coordinates: northLine(400) }],
      200,
      50,
    )
    expect(bbox).not.toBeNull()
    const [west, south, east, north] = bbox!
    expect(west).toBeLessThan(START[0])
    expect(east).toBeGreaterThan(START[0])
    expect(south).toBeLessThan(START[1])
    expect(north).toBeGreaterThan(START[1])
    // 200 m de ruta + 50 m de margen ≈ 250 m, no los 400 m completos.
    expect((north - south) * 111_195).toBeLessThan(320)

    const quantized = quantizeBBox([-110.3128, 24.1426, -110.3001, 24.1552], 0.004)
    const quantizedAgain = quantizeBBox(quantized, 0.004)
    expect(quantizedAgain).toEqual(quantized)
    expect(trafficSignalBBoxForSegments([], 200)).toBeNull()
  })

  it('filtra semáforos lejanos y los ordena a lo largo de la ruta', () => {
    const segments = [{ coordinates: northLine(300, 6) }]
    const nearStart = {
      id: 'near-start',
      lng: START[0] + 0.00005,
      lat: START[1] + 0.0001,
    }
    const nearEnd = {
      id: 'near-end',
      lng: START[0],
      lat: START[1] + 250 / 111_195,
    }
    const far = {
      id: 'far',
      lng: START[0] + 0.01,
      lat: START[1] + 0.001,
    }

    const result = filterSignalsNearSegments(
      [nearEnd, far, nearStart],
      segments,
      25,
      10,
    )
    expect(result.map((signal) => signal.id)).toEqual([
      'near-start',
      'near-end',
    ])
    expect(filterSignalsNearSegments([far], segments)).toEqual([])
  })
})
