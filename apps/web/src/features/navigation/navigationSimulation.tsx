import { StrictMode, useEffect, useState } from 'react'
import { Gauge, Pause, Play, RotateCcw } from 'lucide-react'
import { createRoot } from 'react-dom/client'
import type { ValhallaTrip } from '@nortia/shared'
import App from '../../App'
import { distanceMeters, bearingDegrees, type LatLng } from './geo'
import { MANEUVER_3D_SCENARIOS } from './maneuver3d/samples'

type SimulationSnapshot = {
  paused: boolean
  speed: number
  distance: number
  total: number
  arrived: boolean
}

type SimulationController = {
  snapshot: () => SimulationSnapshot
  togglePause: () => void
  restart: () => void
  cycleSpeed: () => void
}

declare global {
  interface Window {
    __nortiaNavigationSimulation?: SimulationController
  }
}

const METERS_PER_SECOND = 5.2
const SPEEDS = [0.7, 1, 1.5, 2] as const

function encodeValue(value: number): string {
  let next = value < 0 ? ~(value << 1) : value << 1
  let output = ''
  while (next >= 0x20) {
    output += String.fromCharCode((0x20 | (next & 0x1f)) + 63)
    next >>= 5
  }
  return output + String.fromCharCode(next + 63)
}

function encodePolyline6(points: Array<{ lat: number; lng: number }>): string {
  let previousLat = 0
  let previousLng = 0
  let encoded = ''
  for (const point of points) {
    const lat = Math.round(point.lat * 1_000_000)
    const lng = Math.round(point.lng * 1_000_000)
    encoded += encodeValue(lat - previousLat)
    encoded += encodeValue(lng - previousLng)
    previousLat = lat
    previousLng = lng
  }
  return encoded
}

/** Un punto geográfico a una distancia y rumbo dados. */
function offsetPoint(start: LatLng, bearing: number, meters: number): LatLng {
  const radius = 6_371_000
  const angular = meters / radius
  const bearingRadians = (bearing * Math.PI) / 180
  const lat1 = (start.lat * Math.PI) / 180
  const lng1 = (start.lng * Math.PI) / 180
  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(angular) +
      Math.cos(lat1) * Math.sin(angular) * Math.cos(bearingRadians),
  )
  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(bearingRadians) * Math.sin(angular) * Math.cos(lat1),
      Math.cos(angular) - Math.sin(lat1) * Math.sin(lat2),
    )
  return { lat: (lat2 * 180) / Math.PI, lng: (lng2 * 180) / Math.PI }
}

function createSimulationTrip(): {
  trip: ValhallaTrip
  coordinates: LatLng[]
  cumulative: number[]
  turnDistance: number
} {
  const sample = MANEUVER_3D_SCENARIOS.find(
    (scenario) => scenario.id === 'real-turn',
  )!
  const route = sample.geometry.route
  const first = route[0]
  const second = route[1]
  const actionIndex = route.findIndex(
    (point) => point.distance >= sample.geometry.actionDistance - 0.01,
  )
  if (!first || !second || actionIndex < 0 || route.length < 3) {
    throw new Error('La ruta local de simulación está incompleta')
  }

  const firstPoint = { lat: first.lat, lng: first.lng }
  const nextPoint = { lat: second.lat, lng: second.lng }
  const inboundBearing = bearingDegrees(firstPoint, nextPoint)
  // Extiende la entrada por la misma vía para que el recorrido vaya desde A,
  // active la maniobra dentro del umbral habitual y termine en B.
  const coordinates: LatLng[] = [
    offsetPoint(firstPoint, inboundBearing + 180, 240),
    offsetPoint(firstPoint, inboundBearing + 180, 120),
    ...route.map((point) => ({ lat: point.lat, lng: point.lng })),
  ]
  const cumulative = [0]
  for (let index = 1; index < coordinates.length; index += 1) {
    cumulative.push(
      cumulative[index - 1] + distanceMeters(coordinates[index - 1], coordinates[index]),
    )
  }
  const turnShapeIndex = actionIndex + 2
  const totalDistance = cumulative[cumulative.length - 1] ?? 0
  const turnDistance = cumulative[turnShapeIndex] ?? 0
  const averageSpeed = 5.2
  const shape = encodePolyline6(coordinates)
  const trip: ValhallaTrip = {
    locations: [
      {
        lat: coordinates[0].lat,
        lon: coordinates[0].lng,
        name: 'Punto A · Inicio',
      },
      {
        lat: coordinates[coordinates.length - 1].lat,
        lon: coordinates[coordinates.length - 1].lng,
        name: 'Punto B · Destino',
      },
    ],
    legs: [
      {
        shape,
        summary: {
          length: totalDistance / 1000,
          time: totalDistance / averageSpeed,
        },
        maneuvers: [
          {
            type: 1,
            instruction: 'Continúa por la ruta hacia Antonio Navarro.',
            verbal_pre_transition_instruction:
              'Continúa por la ruta hacia Antonio Navarro.',
            begin_shape_index: 0,
            end_shape_index: Math.max(0, turnShapeIndex - 1),
            time: turnDistance / averageSpeed,
            begin_street_names: ['Calle Antonio Navarro'],
          },
          {
            type: 10,
            instruction: 'Gira a la derecha en Antonio Navarro.',
            verbal_pre_transition_instruction:
              'Gira a la derecha en Antonio Navarro.',
            begin_shape_index: turnShapeIndex,
            end_shape_index: Math.min(
              coordinates.length - 1,
              turnShapeIndex + 2,
            ),
            time: Math.max(1, (totalDistance - turnDistance) / averageSpeed),
            street_names: ['Félix Ortega'],
            begin_street_names: ['Calle Antonio Navarro'],
          },
          {
            type: 4,
            instruction: 'Has llegado al punto B.',
            verbal_pre_transition_instruction: 'Has llegado al destino.',
            begin_shape_index: coordinates.length - 1,
            end_shape_index: coordinates.length - 1,
            time: 0,
          },
        ],
      },
    ],
    summary: {
      length: totalDistance / 1000,
      time: totalDistance / averageSpeed,
    },
    units: 'kilometers',
    language: 'es',
  }
  return { trip, coordinates, cumulative, turnDistance }
}

function pointAtDistance(
  coordinates: LatLng[],
  cumulative: number[],
  distance: number,
): { point: LatLng; heading: number } {
  const target = Math.max(0, Math.min(cumulative.at(-1) ?? 0, distance))
  let index = 0
  while (index < cumulative.length - 2 && cumulative[index + 1] < target) {
    index += 1
  }
  const start = coordinates[index]
  const end = coordinates[index + 1] ?? start
  const segmentDistance = cumulative[index + 1] - cumulative[index]
  const fraction =
    segmentDistance > 0 ? (target - cumulative[index]) / segmentDistance : 0
  return {
    point: {
      lat: start.lat + (end.lat - start.lat) * fraction,
      lng: start.lng + (end.lng - start.lng) * fraction,
    },
    heading: bearingDegrees(start, end),
  }
}

function installSimulation(
  coordinates: LatLng[],
  cumulative: number[],
): SimulationController {
  let distance = 0
  let paused = false
  let speedIndex = 1
  let previousTime = performance.now()
  let arrivedAt: number | null = null
  let nextWatcherId = 1
  const watchers = new Map<number, PositionCallback>()
  const total = cumulative.at(-1) ?? 0

  const currentPosition = (): GeolocationPosition => {
    const { point, heading } = pointAtDistance(coordinates, cumulative, distance)
    return {
      coords: {
        latitude: point.lat,
        longitude: point.lng,
        accuracy: 4.5,
        altitude: null,
        altitudeAccuracy: null,
        heading,
        speed: paused || arrivedAt ? 0 : METERS_PER_SECOND * SPEEDS[speedIndex],
      },
      timestamp: Date.now(),
    } as GeolocationPosition
  }
  const broadcast = () => {
    const position = currentPosition()
    for (const watcher of watchers.values()) watcher(position)
  }
  const geolocation = {
    watchPosition(success: PositionCallback) {
      const id = nextWatcherId++
      watchers.set(id, success)
      success(currentPosition())
      return id
    },
    clearWatch(id: number) {
      watchers.delete(id)
    },
    getCurrentPosition(success: PositionCallback) {
      success(currentPosition())
    },
  } as Geolocation

  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: geolocation,
  })

  const controller: SimulationController = {
    snapshot: () => ({
      paused,
      speed: SPEEDS[speedIndex],
      distance,
      total,
      arrived: arrivedAt !== null,
    }),
    togglePause() {
      if (arrivedAt !== null) return
      paused = !paused
      previousTime = performance.now()
      broadcast()
    },
    restart() {
      distance = 0
      paused = false
      arrivedAt = null
      previousTime = performance.now()
      broadcast()
    },
    cycleSpeed() {
      speedIndex = (speedIndex + 1) % SPEEDS.length
      broadcast()
    },
  }
  window.__nortiaNavigationSimulation = controller

  window.setInterval(() => {
    const now = performance.now()
    if (!paused && arrivedAt === null) {
      distance = Math.min(
        total,
        distance +
          ((now - previousTime) / 1000) *
            METERS_PER_SECOND *
            SPEEDS[speedIndex],
      )
      if (distance >= total) arrivedAt = now
      broadcast()
    } else if (arrivedAt !== null && now - arrivedAt >= 4_000) {
      distance = 0
      arrivedAt = null
      broadcast()
    }
    previousTime = now
  }, 120)
  return controller
}

function SimulationControls() {
  const [snapshot, setSnapshot] = useState<SimulationSnapshot | null>(null)
  useEffect(() => {
    const update = () =>
      setSnapshot(window.__nortiaNavigationSimulation?.snapshot() ?? null)
    update()
    const timer = window.setInterval(update, 180)
    return () => window.clearInterval(timer)
  }, [])

  if (!snapshot) return null
  const percent =
    snapshot.total > 0
      ? Math.min(100, (snapshot.distance / snapshot.total) * 100)
      : 0
  const remaining = Math.max(0, snapshot.total - snapshot.distance)
  const toggleLabel = snapshot.paused ? 'Reanudar simulación' : 'Pausar simulación'

  return (
    <>
      <style>{`
        body[data-nortia-simulation="true"] #root main[data-junction-layout] {
          height: calc(100dvh - 52px);
          margin-top: 52px;
        }
      `}</style>
      <header className="fixed inset-x-0 top-0 z-[100] flex h-[52px] items-center justify-between gap-3 border-b border-white/10 bg-[#071523]/95 px-3 text-white shadow-[0_6px_24px_rgba(4,13,22,.24)] backdrop-blur-xl sm:px-5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="size-2 shrink-0 rounded-full bg-[#56d6a5] shadow-[0_0_10px_rgba(86,214,165,.75)]" />
          <span className="truncate text-[10px] font-bold uppercase tracking-[.17em] text-[#c5d5df] sm:text-xs">
            Simulación en vivo
          </span>
          <span className="hidden text-xs text-white/45 sm:inline">·</span>
          <span className="hidden truncate text-xs text-white/70 sm:inline">
            Punto A → Punto B
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span
            data-testid="simulation-speed"
            className="min-w-10 rounded-md bg-white/8 px-2 py-1 text-center text-xs font-semibold tabular-nums text-white/80"
          >
            {snapshot.speed}×
          </span>
          <button
            type="button"
            aria-label="Cambiar velocidad"
            title="Cambiar velocidad"
            onClick={() =>
              window.__nortiaNavigationSimulation?.cycleSpeed()
            }
            className="grid size-9 place-items-center rounded-lg border border-white/15 bg-white/5 text-white/75 transition-colors hover:bg-white/12 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7fc6ff]"
          >
            <Gauge aria-hidden="true" size={16} />
          </button>
          <button
            type="button"
            aria-label={toggleLabel}
            title={toggleLabel}
            disabled={snapshot.arrived}
            onClick={() =>
              window.__nortiaNavigationSimulation?.togglePause()
            }
            className="grid size-9 place-items-center rounded-lg border border-white/15 bg-white/5 text-white/85 transition-colors hover:bg-white/12 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7fc6ff]"
          >
            {snapshot.paused ? (
              <Play aria-hidden="true" size={16} />
            ) : (
              <Pause aria-hidden="true" size={16} />
            )}
          </button>
          <button
            type="button"
            aria-label="Reiniciar recorrido"
            title="Reiniciar recorrido"
            onClick={() =>
              window.__nortiaNavigationSimulation?.restart()
            }
            className="grid size-9 place-items-center rounded-lg border border-white/15 bg-white/5 text-white/75 transition-colors hover:bg-white/12 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7fc6ff]"
          >
            <RotateCcw aria-hidden="true" size={15} />
          </button>
        </div>
        <div className="absolute inset-x-0 bottom-0 h-[2px] bg-white/10">
          <div
            data-testid="simulation-progress"
            className="h-full bg-gradient-to-r from-[#5cd5cb] via-[#58a9ff] to-[#f4c84a] transition-[width] duration-150"
            style={{ width: `${percent}%` }}
          />
        </div>
        <span className="sr-only" aria-live="polite">
          {snapshot.arrived
            ? 'Llegaste al punto B'
            : `${Math.round(remaining)} metros hasta el punto B`}
        </span>
      </header>
    </>
  )
}

export function startNavigationSimulation(root: HTMLElement): void {
  const { trip, coordinates, cumulative } = createSimulationTrip()

  window.localStorage.setItem('nortia.locale', 'es')
  window.localStorage.setItem(
    'nortia.junctionView.settings',
    JSON.stringify({
      mode: 'split',
      layout: 'auto',
      trigger: 'all_maneuvers',
      distanceM: 200,
      duration: 'until_passed',
    }),
  )
  window.localStorage.setItem('nortia.map.preferences', JSON.stringify({
    mapStyle: 'mercedes',
    is3D: false,
    immersive3D: false,
    hillshade: false,
  }))
  window.localStorage.setItem('nortia.navigation.muted', '1')
  window.sessionStorage.setItem(
    'nortia.navigation.session',
    JSON.stringify({
      trip,
      mode: 'walk',
      language: 'es',
      stops: [],
      createdAt: Date.now(),
    }),
  )
  document.body.dataset.nortiaSimulation = 'true'

  installSimulation(coordinates, cumulative)
  createRoot(root).render(
    <StrictMode>
      <App />
      <SimulationControls />
    </StrictMode>,
  )
}
