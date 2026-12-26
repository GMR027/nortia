import { describe, expect, it } from 'vitest'
import type { ValhallaTrip } from '@nortia/shared'
import {
  angleDifference,
  bearingRelativeToMap,
  distanceMeters,
  projectOnSegment,
} from './geo'
import { metersPerPixel, scaleBarFor } from './mapScale'
import {
  ARRIVAL_BASE_RADIUS_M,
  ARRIVAL_MAX_RADIUS_M,
  OFF_ROUTE_CHECK_INTERVAL_MS,
  OFF_ROUTE_RETRY_COOLDOWN_MS,
  arrivalThreshold,
  buildNavigationRoute,
  buildNavigationSurfaces,
  canAutoRecalculate,
  deviationThreshold,
  getNavigationProgress,
  isOffRoute,
  maneuverIconName,
  matchRoute,
  nextGpsMode,
  remainingTripPoints,
  shouldAnnounce,
  trimTripShapes,
  tripDestination,
} from './navigation'

const WALK_SHAPE =
  'ypp`m@lv}kqEaEuEmMaNsGoGsIgIoToQ_VwRgXuSuZiU{Z_VsXcTe[}U{[uUut@{j@g^mXiTsOox@om@sw@gm@yY}To\\wVup@}f@yu@ok@gs@aj@gu@}k@ch@xw@u\\uX}t@mm@iu@cj@qh@fz@gh@xy@yh@tz@yg@by@kh@|y@mh@`z@eh@vy@kHjL'

const start = { lat: 24.142621, lng: -110.312823 }
const end = { lat: 24.162034, lng: -110.308971 }

const trip: ValhallaTrip = {
  locations: [
    { lat: start.lat, lon: start.lng, name: 'Origen' },
    { lat: end.lat, lon: end.lng, name: 'Destino' },
  ],
  legs: [
    {
      shape: WALK_SHAPE,
      summary: { length: 2.938, time: 1200 },
      maneuvers: [
        {
          type: 1,
          instruction: 'Camina por Isabel la Católica.',
          verbal_pre_transition_instruction:
            'Camina por Isabel la Católica. Después gira a la derecha.',
          time: 120,
          begin_shape_index: 0,
          end_shape_index: 8,
          street_names: ['Isabel la Católica'],
        },
        {
          type: 10,
          instruction: 'Gira a la derecha en Malecón.',
          verbal_pre_transition_instruction: 'Gira a la derecha en Malecón.',
          time: 600,
          begin_shape_index: 8,
          end_shape_index: 30,
          begin_street_names: ['Isabel la Católica'],
          street_names: ['Malecón'],
        },
        {
          type: 4,
          instruction: 'Has llegado a tu destino.',
          time: 0,
          begin_shape_index: 35,
          end_shape_index: 35,
        },
      ],
    },
  ],
  summary: { length: 2.938, time: 1200 },
}

describe('navegación', () => {
  it('orienta el marcador GPS respecto al giro de cámara del mapa', () => {
    expect(bearingRelativeToMap(90, 90)).toBe(0)
    expect(bearingRelativeToMap(0, 90)).toBe(-90)
    expect(bearingRelativeToMap(350, 10)).toBe(-20)
    expect(bearingRelativeToMap(Number.NaN, 0)).toBe(0)
  })

  it('recorta la ruta hasta el progreso para el seguimiento inmersivo', () => {
    const route = buildNavigationRoute(trip)
    const full = trimTripShapes(trip, 0)
    const half = trimTripShapes(trip, 0.5)

    expect(route).not.toBeNull()
    expect(full).toHaveLength(1)
    expect(half).toHaveLength(1)
    expect(half[0].length).toBeLessThan(full[0].length)
    expect(half[0][0]).not.toEqual(full[0][0])
    expect(
      distanceMeters(
        { lng: half[0][0][0], lat: half[0][0][1] },
        { lng: full[0][full[0].length - 1][0], lat: full[0][full[0].length - 1][1] },
      ),
    ).toBeLessThan(
      distanceMeters(
        { lng: full[0][0][0], lat: full[0][0][1] },
        { lng: full[0][full[0].length - 1][0], lat: full[0][full[0].length - 1][1] },
      ),
    )
    expect(trimTripShapes(trip, 1)).toEqual([])
    expect(trimTripShapes(trip, -1)).toHaveLength(1)
  })

  it('construye la geometría y las maniobras del trip', () => {
    const route = buildNavigationRoute(trip)

    expect(route).not.toBeNull()
    expect(route?.coordinates).toHaveLength(36)
    expect(route?.totalDistance).toBeGreaterThan(2_000)
    expect(route?.maneuvers).toHaveLength(3)
    expect(route?.legs).toHaveLength(1)
    expect(route?.maneuvers[1]?.streetName).toBe('Malecón')
  })

  it('encuentra la próxima maniobra y la vía actual al inicio', () => {
    const route = buildNavigationRoute(trip)!
    const now = Date.UTC(2026, 0, 1, 12, 0, 0)
    const progress = getNavigationProgress(route, start, 45, now)

    expect(progress.progress).toBeLessThan(0.05)
    expect(progress.currentManeuver?.type).toBe(1)
    expect(progress.currentStreet).toBe('Isabel la Católica')
    expect(progress.nextManeuver?.type).toBe(10)
    expect(progress.distanceToNext).toBeGreaterThan(0)
    expect(progress.remainingTime).toBeGreaterThan(0)
    expect(progress.arrived).toBe(false)
    expect(progress.eta.getTime()).toBe(now + progress.remainingTime * 1000)
  })

  it('muestra la maniobra encadenada solo si Valhalla la marca', () => {
    expect(
      getNavigationProgress(buildNavigationRoute(trip)!, start, 45)
        .followingManeuver,
    ).toBeNull()

    const chained = {
      ...trip,
      legs: trip.legs.map((leg) => ({
        ...leg,
        maneuvers: leg.maneuvers?.map((maneuver) =>
          maneuver.type === 10
            ? { ...maneuver, verbal_multi_cue: true }
            : maneuver,
        ),
      })),
    }
    expect(
      getNavigationProgress(buildNavigationRoute(chained)!, start, 45)
        .followingManeuver?.type,
    ).toBe(4)
  })

  it('detecta la llegada y la distancia fuera de ruta', () => {
    const route = buildNavigationRoute(trip)!
    const arrived = getNavigationProgress(route, end, 45)
    const offRoute = getNavigationProgress(route, {
      lat: start.lat + 0.01,
      lng: start.lng,
    }, null)

    expect(arrived.arrived).toBe(true)
    expect(arrived.distanceToDestination).toBeLessThan(1)
    expect(arrived.progress).toBeGreaterThan(0.95)
    expect(offRoute.distanceFromRoute).toBeGreaterThan(500)
    expect(tripDestination(trip)).toMatchObject({
      lat: end.lat,
      lng: end.lng,
    })
    expect(
      tripDestination({
        ...trip,
        legs: [],
      }),
    ).toMatchObject({ lat: end.lat, lng: end.lng })
  })

  it('amplía el radio de llegada según la precisión del GPS', () => {
    expect(arrivalThreshold()).toBe(ARRIVAL_BASE_RADIUS_M)
    expect(arrivalThreshold(5)).toBe(ARRIVAL_BASE_RADIUS_M)
    expect(arrivalThreshold(30)).toBe(45)
    expect(arrivalThreshold(100)).toBe(ARRIVAL_MAX_RADIUS_M)

    const route = buildNavigationRoute(trip)!
    const nearEnd = { lat: end.lat + 0.00027, lng: end.lng }
    const accurate = getNavigationProgress(route, nearEnd, null, Date.now(), 5)
    const imprecise = getNavigationProgress(
      route,
      nearEnd,
      null,
      Date.now(),
      30,
    )

    expect(accurate.arrived).toBe(false)
    expect(imprecise.arrived).toBe(true)
  })

  it('cambia a GPS lento tras tres rumbos rectos y vuelve en curva', () => {
    const first = nextGpsMode('high', 90, 92, 0)
    const second = nextGpsMode('high', 90, 92, first.straightSamples)
    const third = nextGpsMode('high', 90, 92, second.straightSamples)

    expect(first).toEqual({ mode: 'high', straightSamples: 1 })
    expect(second).toEqual({ mode: 'high', straightSamples: 2 })
    expect(third).toEqual({ mode: 'low', straightSamples: 0 })
    expect(nextGpsMode('low', 90, 120, 0)).toEqual({
      mode: 'high',
      straightSamples: 0,
    })
  })

  it('comprueba el desvío cada 10 s y respeta el umbral de 50 m', () => {
    expect(OFF_ROUTE_CHECK_INTERVAL_MS).toBe(10_000)
    expect(deviationThreshold(5)).toBe(50)
    expect(deviationThreshold(40)).toBe(80)
    expect(isOffRoute(60, 5)).toBe(true)
    expect(isOffRoute(60, 40)).toBe(false)
  })

  it('espera antes de reintentar un recálculo automático', () => {
    expect(OFF_ROUTE_RETRY_COOLDOWN_MS).toBe(30_000)
    expect(canAutoRecalculate(null)).toBe(true)
    expect(canAutoRecalculate(1_000, 20_000)).toBe(false)
    expect(canAutoRecalculate(1_000, 31_000)).toBe(true)
  })

  it('dispara la voz solo dentro de los 400 m', () => {
    expect(shouldAnnounce(500, false)).toBe(false)
    expect(shouldAnnounce(400, false)).toBe(true)
    expect(shouldAnnounce(400, true)).toBe(false)
    expect(shouldAnnounce(10, false)).toBe(false)
  })

  it('mapea los tipos de maniobra a iconos', () => {
    expect(maneuverIconName(10)).toBe('right')
    expect(maneuverIconName(15)).toBe('left')
    expect(maneuverIconName(26)).toBe('roundabout')
    expect(maneuverIconName(4)).toBe('destination')
    expect(maneuverIconName(1)).toBe('straight')
    expect(maneuverIconName(99)).toBe('default')
  })

  it('conserva carriles, salidas de glorieta y avisos de túnel', () => {
    const route = buildNavigationRoute({
      ...trip,
      legs: [
        {
          ...trip.legs[0],
          maneuvers: [
            {
              type: 26,
              instruction: 'Entra en la glorieta.',
              begin_shape_index: 8,
              end_shape_index: 10,
              roundabout_exit_count: 2,
              lanes: [
                { directions: 10, active: 8 },
                { directions: 10, valid: 8 },
                { directions: 2, valid: 0 },
              ],
            },
            {
              type: 15,
              instruction: 'Sal por el túnel.',
              begin_shape_index: 12,
              end_shape_index: 16,
              tunnel: true,
            },
          ],
        },
      ],
    })!

    expect(route.maneuvers[0]).toMatchObject({
      type: 26,
      roundaboutExit: 2,
    })
    expect(route.maneuvers[0]?.lanes).toHaveLength(3)
    expect(route.maneuvers[1]?.tunnel).toBe(true)
  })

  it('convierte túneles y puentes en distancias de la ruta', () => {
    const route = buildNavigationRoute(trip)!
    const surfaces = buildNavigationSurfaces(route, [
      [
        {
          tunnel: true,
          begin_shape_index: 8,
          end_shape_index: 12,
          names: ['Túnel El Caracol'],
        },
        {
          bridge: true,
          begin_shape_index: 20,
          end_shape_index: 24,
        },
      ],
    ])

    expect(surfaces).toHaveLength(2)
    expect(surfaces[0]).toMatchObject({
      kind: 'tunnel',
      name: 'Túnel El Caracol',
    })
    expect(surfaces[0]?.beginDistance).toBeGreaterThan(0)
    expect(surfaces[1]?.kind).toBe('bridge')
    expect(surfaces[1]?.beginDistance).toBeGreaterThan(
      surfaces[0]?.beginDistance ?? 0,
    )
  })

  it('prepara los puntos que faltan para recalcular', () => {
    const points = remainingTripPoints(trip, 0, start)

    expect(points).toHaveLength(2)
    expect(points[0]).toMatchObject(start)
    expect(points[1]).toMatchObject({ lat: end.lat, lng: end.lng })
  })

  it('mide distancias, rumbos y proyecciones', () => {
    expect(distanceMeters({ lat: 0, lng: 0 }, { lat: 0, lng: 0.001 })).toBeCloseTo(
      111,
      -1,
    )
    expect(angleDifference(350, 10)).toBe(20)

    const projection = projectOnSegment(
      { lat: 0.001, lng: 0.5 },
      { lat: 0, lng: 0 },
      { lat: 0, lng: 1 },
    )

    expect(projection.t).toBeCloseTo(0.5, 2)
    expect(projection.distance).toBeGreaterThan(100)
  })

  it('calcula la escala del mapa con distancias redondas', () => {
    expect(metersPerPixel(0, 0)).toBeCloseTo(156543, 0)

    const street = scaleBarFor(16, start.lat)
    expect(street.unit).toBe('m')
    expect(street.value).toBe(100)
    expect(street.widthPx).toBeGreaterThan(24)
    expect(street.widthPx).toBeLessThanOrEqual(84)

    const regional = scaleBarFor(12, start.lat)
    expect(regional.unit).toBe('km')
    expect([1, 2, 5]).toContain(regional.value)
    expect(regional.widthPx).toBeLessThanOrEqual(84)
  })
})

describe('continuidad sobre la ruta', () => {
  // Ida de ~1 km al norte y vuelta por la misma calle.
  const step = 100 / 111_195
  const out = Array.from({ length: 11 }, (_, index) => index * 100)
  const alongs = [...out, ...out.slice(0, -1).map((_, i) => 1_000 - (i + 1) * 100)]
  const coordinates = alongs.map((meters): [number, number] => [
    -110,
    24 + (meters / 100) * step,
  ])
  const cumulative = alongs.map((_, index) => index * 100)
  const route = {
    coordinates,
    cumulative,
    totalDistance: 2_000,
  } as unknown as Parameters<typeof matchRoute>[0]
  const at = (meters: number) => ({ lat: 24 + (meters / 100) * step, lng: -110 })

  it('empieza en el tramo de ida aunque la vuelta pase por el mismo sitio', () => {
    expect(matchRoute(route, at(20)).distanceAlong).toBeCloseTo(20, -1)
  })

  it('avanza por la ida y luego por la vuelta sin saltar', () => {
    let along: number | null = null
    for (let travelled = 0; travelled <= 2_000; travelled += 20) {
      const meters = travelled <= 1_000 ? travelled : 2_000 - travelled
      along = matchRoute(route, at(meters), 5, along).distanceAlong
      expect(Math.abs(along - travelled)).toBeLessThan(45)
    }
  })
})
