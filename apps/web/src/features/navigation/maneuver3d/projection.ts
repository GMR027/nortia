import { clamp } from '../geo'
import type { ManeuverRoutePoint } from '../maneuverMap'
import type { LngLatTuple, LocalPoint } from './types'

const METERS_PER_DEGREE_LAT = 111_195

export type LocalProjection = {
  originLng: number
  originLat: number
  approachBearing: number
  project: (lng: number, lat: number) => LocalPoint
  unproject: (point: LocalPoint) => LngLatTuple
}

/**
 * Proyecta longitud/latitud a un plano local en metros con la aproximación
 * apuntando hacia +Y (arriba en pantalla). +X es la derecha del recorrido.
 */
export function createRouteUpProjection(
  origin: { lng: number; lat: number },
  approachBearing: number,
): LocalProjection {
  const bearing = (approachBearing * Math.PI) / 180
  const sinB = Math.sin(bearing)
  const cosB = Math.cos(bearing)
  const metersPerLng =
    METERS_PER_DEGREE_LAT * Math.max(0.1, Math.cos((origin.lat * Math.PI) / 180))

  return {
    originLng: origin.lng,
    originLat: origin.lat,
    approachBearing,
    project(lng, lat) {
      const east = (lng - origin.lng) * metersPerLng
      const north = (lat - origin.lat) * METERS_PER_DEGREE_LAT
      return {
        x: east * cosB - north * sinB,
        y: east * sinB + north * cosB,
      }
    },
    unproject(point) {
      const east = point.x * cosB + point.y * sinB
      const north = -point.x * sinB + point.y * cosB
      return [
        origin.lng + east / metersPerLng,
        origin.lat + north / METERS_PER_DEGREE_LAT,
      ]
    },
  }
}

export function routePointAtDistance(
  route: ManeuverRoutePoint[],
  distance: number,
): ManeuverRoutePoint | null {
  if (route.length === 0) return null
  if (route.length === 1) return route[0]

  const first = route[0]
  const last = route[route.length - 1]
  const target = clamp(distance, first.distance, last.distance)

  let index = 0
  while (index < route.length - 2 && route[index + 1].distance < target) {
    index += 1
  }
  const a = route[index]
  const b = route[index + 1] ?? a
  const span = b.distance - a.distance
  const fraction = span > 0 ? (target - a.distance) / span : 0
  return {
    lng: a.lng + (b.lng - a.lng) * fraction,
    lat: a.lat + (b.lat - a.lat) * fraction,
    distance: target,
  }
}

export function sliceRouteWindow(
  route: ManeuverRoutePoint[],
  fromDistance: number,
  toDistance: number,
): ManeuverRoutePoint[] {
  if (route.length < 2) return [...route]
  const first = route[0]
  const last = route[route.length - 1]
  const from = clamp(fromDistance, first.distance, last.distance)
  const to = clamp(Math.max(toDistance, from), from, last.distance)

  const start = routePointAtDistance(route, from)
  const end = routePointAtDistance(route, to)
  if (!start || !end) return []

  const points: ManeuverRoutePoint[] = [start]
  for (const point of route) {
    if (point.distance > from + 0.02 && point.distance < to - 0.02) {
      points.push(point)
    }
  }
  points.push(end)
  return points
}
