import type { ValhallaTrip } from '@nortia/shared'

export type PlannerStop = {
  id: string
  label: string
  detail?: string
  lat: number
  lng: number
}

export type StopRole = 'origin' | 'stop' | 'destination'

export type StopSlot = {
  id: string
  role: StopRole
  query: string
  point: PlannerStop | null
}

export type RouteCandidate = {
  trip: ValhallaTrip
  ascent: number | null
}

export type PlannerStatus = 'idle' | 'loading' | 'ready' | 'error'

export type PlannerError =
  | 'routeError'
  | 'routeUnavailable'
  | 'noRoute'
  | 'offlineMissingPack'
