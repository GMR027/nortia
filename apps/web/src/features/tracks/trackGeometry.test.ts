import { describe, expect, it } from 'vitest'
import {
  ascentMeters,
  buildElevationProfile,
  gradePercent,
  isPlausibleStep,
  isUsableFix,
  minimumStepM,
  normalizeTrackPoints,
  parseElevationProfile,
  parseWaypoints,
  slopeLevel,
  trackDistanceM,
  trackEwkt,
  trackRouteStops,
} from './trackGeometry'
import type { TrackElevationPoint } from './types'

describe('geometría de recorridos', () => {
  it('construye un LINESTRING EWKT con Turf', () => {
    expect(
      trackEwkt([
        [-110.3128, 24.1426],
        [-110.31, 24.1456],
      ]),
    ).toBe(
      'SRID=4326;LINESTRING(-110.312800 24.142600,-110.310000 24.145600)',
    )
  })

  it('mide la distancia horizontal con Turf', () => {
    const meters = trackDistanceM([
      [-110.3128, 24.1426],
      [-110.31, 24.1456],
    ])
    expect(meters).toBeGreaterThan(400)
    expect(meters).toBeLessThan(500)
    expect(trackDistanceM([[-110.3, 24.1]])).toBe(0)
  })

  it('calcula el ascenso acumulado sin sumar ruido', () => {
    const profile: TrackElevationPoint[] = [
      { lng: 0, lat: 0, ele: 100, d: 0 },
      { lng: 0, lat: 0, ele: 101, d: 20 },
      { lng: 0, lat: 0, ele: 103, d: 40 },
      { lng: 0, lat: 0, ele: 102, d: 60 },
      { lng: 0, lat: 0, ele: 105, d: 80 },
    ]
    expect(ascentMeters(profile)).toBe(5)
    expect(ascentMeters([])).toBe(0)
  })

  it('crea y limpia el perfil de elevación', () => {
    expect(
      buildElevationProfile([
        { lng: -110.3, lat: 24.1, ele: 12.44, distanceM: 0 },
        { lng: -110.31, lat: 24.11, ele: null, distanceM: 10 },
      ]),
    ).toEqual([
      { lng: -110.3, lat: 24.1, ele: 12.4, d: 0 },
      { lng: -110.31, lat: 24.11, ele: null, d: 10 },
    ])

    expect(
      parseElevationProfile([
        { lng: -110.3, lat: 24.1, ele: 12, d: 0 },
        { lng: 'x', lat: 24.1, ele: 12, d: 0 },
        null,
      ]),
    ).toEqual([{ lng: -110.3, lat: 24.1, ele: 12, d: 0 }])
    expect(parseElevationProfile('nada')).toEqual([])
  })

  it('calcula la pendiente y su nivel', () => {
    expect(
      gradePercent(
        { ele: 10, d: 0 },
        { ele: 11, d: 100 },
      ),
    ).toBe(1)
    expect(
      gradePercent(
        { ele: 10, d: 0 },
        { ele: null, d: 100 },
      ),
    ).toBeNull()

    expect(slopeLevel(0)).toBe('flat')
    expect(slopeLevel(2.9)).toBe('flat')
    expect(slopeLevel(3)).toBe('moderate')
    expect(slopeLevel(-7.9)).toBe('moderate')
    expect(slopeLevel(8)).toBe('steep')
    expect(slopeLevel(null)).toBe('unknown')
  })

  it('normaliza waypoints y calcula paradas reutilizables', () => {
    expect(
      parseWaypoints([
        { lat: 24.1, lng: -110.3, label: '  Mirador  ' },
        { lat: 95, lng: -110.3 },
        { lat: 24.2, lng: -110.4, label: '' },
      ]),
    ).toEqual([
      { lat: 24.1, lng: -110.3, label: 'Mirador' },
      { lat: 24.2, lng: -110.4 },
    ])

    const stops = trackRouteStops(
      {
        points: [
          [-110.3, 24.1],
          [-110.31, 24.11],
          [-110.32, 24.12],
          [-110.33, 24.13],
          [-110.34, 24.14],
        ],
        waypoints: [
          { lat: 24.1, lng: -110.3, label: 'Inicio' },
          { lat: 24.11, lng: -110.31, label: 'Uno' },
          { lat: 24.12, lng: -110.32, label: 'Dos' },
          { lat: 24.13, lng: -110.33, label: 'Tres' },
          { lat: 24.14, lng: -110.34, label: 'Fin' },
        ],
      },
      2,
    )
    expect(stops?.origin).toEqual({ lat: 24.1, lng: -110.3, label: null })
    expect(stops?.destination).toEqual({ lat: 24.14, lng: -110.34, label: null })
    expect(stops?.stops).toEqual([
      { lat: 24.11, lng: -110.31, label: 'Uno' },
      { lat: 24.13, lng: -110.33, label: 'Tres' },
    ])
  })

  it('normaliza el trazado dentro del viewBox', () => {
    const points = normalizeTrackPoints(
      [
        { lng: -110.32, lat: 24.1, ele: null, d: 0 },
        { lng: -110.3, lat: 24.12, ele: null, d: 100 },
      ],
      800,
      360,
      40,
    )

    expect(points).toHaveLength(2)
    expect(points[0].x).toBeGreaterThanOrEqual(40)
    expect(points[0].x).toBeLessThanOrEqual(760)
    expect(points[0].y).toBeGreaterThanOrEqual(40)
    expect(points[0].y).toBeLessThanOrEqual(320)
  })
})

describe('filtro de lecturas del GPS', () => {
  it('descarta lecturas imprecisas o viejas', () => {
    expect(isUsableFix(8, 500)).toBe(true)
    expect(isUsableFix(120, 500)).toBe(false)
    expect(isUsableFix(8, 60_000)).toBe(false)
  })

  it('pide un paso mayor cuando el error es mayor', () => {
    expect(minimumStepM(3)).toBe(2)
    expect(minimumStepM(20)).toBe(8)
    expect(minimumStepM(50)).toBe(12)
  })

  it('rechaza saltos imposibles', () => {
    expect(isPlausibleStep(30, 1_000)).toBe(true)
    expect(isPlausibleStep(2_000, 1_000)).toBe(false)
  })
})
