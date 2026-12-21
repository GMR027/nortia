import { describe, expect, it } from 'vitest'
import {
  GpxError,
  exportGpx,
  gpxFileName,
  gpxTypeForMode,
  modeFromGpxType,
  parseGpx,
  validateGpxPointCount,
} from './gpx'
import { trackDistanceM } from './trackGeometry'
import type { TrackElevationPoint } from './types'

const START = '2026-12-12T10:00:00.000Z'

function sampleProfile(): { profile: TrackElevationPoint[]; distance: number } {
  const points: Array<[number, number]> = [
    [-110.3, 24.1],
    [-110.305, 24.105],
    [-110.31, 24.11],
  ]
  const distance = trackDistanceM(points)

  return {
    distance,
    profile: [
      {
        lng: points[0][0],
        lat: points[0][1],
        ele: 100,
        d: 0,
        t: START,
      },
      {
        lng: points[1][0],
        lat: points[1][1],
        ele: 105,
        d: distance / 2,
        t: '2026-12-12T10:01:00.000Z',
      },
      {
        lng: points[2][0],
        lat: points[2][1],
        ele: 115,
        d: distance,
        t: '2026-12-12T10:02:00.000Z',
      },
    ],
  }
}

describe('GPX', () => {
  it('exporta metadata, elevación y tiempo por punto', () => {
    const { profile, distance } = sampleProfile()
    const text = exportGpx({
      name: 'Ruta GPX',
      mode: 'walk',
      startedAt: START,
      endedAt: '2026-12-12T10:02:00.000Z',
      distanceM: distance,
      durationS: 120,
      elevationProfile: profile,
    })

    expect(text).toContain('<gpx')
    expect(text).toContain('<trk>')
    expect(text).toContain('<trkpt')
    expect(text).toContain('<ele>100</ele>')
    expect(text).toContain('<time>2026-12-12T10:00:00Z</time>')
    expect(text).toContain('<name>Ruta GPX</name>')
    expect(text).toContain('<type>walking</type>')
  })

  it('exportar e importar conserva puntos y estadísticas', () => {
    const { profile, distance } = sampleProfile()
    const imported = parseGpx(
      exportGpx({
        name: 'Ruta GPX',
        mode: 'walk',
        startedAt: START,
        endedAt: '2026-12-12T10:02:00.000Z',
        distanceM: distance,
        durationS: 120,
        elevationProfile: profile,
      }),
      'ruta.gpx',
    )

    expect(imported.name).toBe('Ruta GPX')
    expect(imported.mode).toBe('walk')
    expect(imported.pointCount).toBe(3)
    expect(imported.recorded.points).toHaveLength(3)
    expect(imported.recorded.distanceM).toBeCloseTo(distance, 0)
    expect(imported.recorded.ascentM).toBe(15)
    expect(imported.recorded.durationS).toBe(120)
    expect(imported.recorded.elevationProfile[0]).toMatchObject({
      ele: 100,
      t: START,
    })
  })

  it('exporta e importa puntos marcados como wpt', () => {
    const { profile, distance } = sampleProfile()
    const text = exportGpx({
      name: 'Con puntos',
      mode: 'walk',
      startedAt: START,
      endedAt: '2026-12-12T10:02:00.000Z',
      distanceM: distance,
      durationS: 120,
      elevationProfile: profile,
      waypoints: [
        {
          lat: 24.105,
          lng: -110.305,
          label: 'Mirador',
          recordedAt: '2026-12-12T10:01:30.000Z',
        },
      ],
    })
    expect(text).toContain('<wpt')
    expect(text).toContain('<name>Mirador</name>')
    const imported = parseGpx(text)
    expect(imported.recorded.waypoints).toEqual([
      {
        lat: 24.105,
        lng: -110.305,
        label: 'Mirador',
        recordedAt: '2026-12-12T10:01:30.000Z',
      },
    ])
  })

  it('interpola horas si el track no las trae', () => {
    const { profile, distance } = sampleProfile()
    const withoutTimes = profile.map(({ t: _t, ...point }) => point)
    const imported = parseGpx(
      exportGpx({
        name: 'Sin horas',
        mode: 'bike',
        startedAt: START,
        endedAt: null,
        distanceM: distance,
        durationS: 120,
        elevationProfile: withoutTimes,
      }),
    )

    expect(imported.recorded.durationS).toBe(120)
    expect(imported.recorded.elevationProfile.every((point) => point.t)).toBe(
      true,
    )
    expect(imported.mode).toBe('bike')
  })

  it('rechaza archivos inválidos y sin trk', () => {
    expect(() => parseGpx('esto no es gpx')).toThrow(GpxError)

    try {
      parseGpx(
        '<?xml version="1.0"?><gpx version="1.1" creator="test"><wpt lat="24.1" lon="-110.3"/></gpx>',
      )
      expect.unreachable()
    } catch (error) {
      expect(error).toBeInstanceOf(GpxError)
      expect((error as GpxError).code).toBe('gpxNoTrack')
    }
  })

  it('limita a 100 000 puntos', () => {
    expect(validateGpxPointCount(100_000)).toBeNull()
    expect(validateGpxPointCount(100_001)).toBe('gpxTooManyPoints')
  })

  it('mapea tipos y nombres de archivo', () => {
    expect(modeFromGpxType('cycling')).toBe('bike')
    expect(modeFromGpxType('walking')).toBe('walk')
    expect(modeFromGpxType('driving')).toBe('car')
    expect(gpxTypeForMode('truck')).toBe('truck')
    expect(gpxFileName('Ruta / mal: nombre')).toBe('Ruta - mal- nombre.gpx')
    expect(gpxFileName('')).toBe('recorrido.gpx')
  })
})
