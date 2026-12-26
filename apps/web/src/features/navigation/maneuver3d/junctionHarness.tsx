import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClient } from '../../../lib/queryClient'
import '../../../index.css'
import '../../../i18n'
import { AuthProvider } from '../../auth/AuthContext'
import { MapPreferencesProvider } from '../../map/MapPreferencesContext'
import { useImmersive3D } from '../../map/useImmersive3D'
import { UserPreferencesProvider } from '../../settings/UserPreferencesContext'
import {
  JUNCTION_PREVIEW_SCENE,
  buildJunctionPreviewCandidate,
} from '../../settings/junctionPreview'
import { JunctionView } from '../JunctionView'
import type { JunctionCandidate } from '../junctionView'
import type { ManeuverSceneGeometry } from '../maneuverMap'
import { MANEUVER_3D_SCENARIOS } from './samples'

const params = new URLSearchParams(window.location.search)
const sceneId = params.get('scene') ?? 'roundabout'

// El banco de pruebas activa el interruptor como lo haría Ajustes:
// ?scene=turn|bridge|roundabout&immersive=0&perf=fast&theme=dark&lanes=1
if (typeof window !== 'undefined') {
  try {
    const current = JSON.parse(
      window.localStorage.getItem('nortia.map.preferences') ?? '{}',
    ) as Record<string, unknown>
    window.localStorage.setItem(
      'nortia.map.preferences',
      JSON.stringify({
        ...current,
        mapStyle: params.get('theme') === 'dark' ? 'dark' : 'mercedes',
        is3D: true,
        immersive3D: params.get('immersive') !== '0',
      }),
    )
    window.localStorage.setItem(
      'nortia.performance.mode',
      params.get('perf') ?? 'detailed',
    )
  } catch {
    // Sin localStorage el banco sigue con los valores por defecto.
  }
}

const scenarios: Record<
  string,
  { geometry: ManeuverSceneGeometry; candidate: JunctionCandidate }
> = {
  roundabout: {
    geometry: JUNCTION_PREVIEW_SCENE,
    candidate: buildJunctionPreviewCandidate(
      'En la glorieta, toma la salida 2',
      120,
    ),
  },
  turn: {
    geometry: MANEUVER_3D_SCENARIOS[0].geometry,
    candidate: {
      id: 'harness-turn',
      kind: 'turn',
      distance: 90,
      distanceMode: 'ahead',
      instruction: 'Gira a la derecha en Antonio Navarro',
      direction: 'right',
      ...(params.get('lanes') === '1'
        ? {
            lanes: [
              { directions: 8 },
              { directions: 2 },
              { directions: 2 | 64, valid: 64 },
              { directions: 64, valid: 64, active: 64 },
            ],
          }
        : {}),
    },
  },
  bridge: {
    geometry: MANEUVER_3D_SCENARIOS[2].geometry,
    candidate: {
      id: 'harness-bridge',
      kind: 'bridge',
      distance: 140,
      distanceMode: 'ahead',
      instruction: 'Continúa por el puente',
      direction: 'straight',
    },
  },
}

const selected = scenarios[sceneId] ?? scenarios.roundabout
const vehicleParam = params.get('vehicle')
const vehicleDistance = vehicleParam !== null ? Number(vehicleParam) : 10
const initialParam = params.get('initial')
const initialDistance = initialParam !== null ? Number(initialParam) : 120

function Harness() {
  const immersive = useImmersive3D()
  const cycle = params.get('cycle') === '1'
  const cycleIds = ['roundabout', 'turn', 'bridge'] as const
  const [cycleIndex, setCycleIndex] = useState(0)
  useEffect(() => {
    if (!cycle) return
    const timer = window.setInterval(
      () => setCycleIndex((index) => (index + 1) % cycleIds.length),
      4500,
    )
    return () => window.clearInterval(timer)
  }, [cycle])
  const current = cycle ? scenarios[cycleIds[cycleIndex]] : selected
  return (
    <div
      className="w-full bg-map-primary p-3"
      style={{ height: '100dvh' }}
      data-debug={JSON.stringify({
        enabled: immersive.enabled,
        preferred: immersive.preferred,
        profile: immersive.profile,
        available: immersive.available,
        reason: immersive.reason,
      })}
    >
      <div
        className="mx-auto flex w-full flex-col"
        style={{ height: '100%', maxWidth: 520 }}
      >
        <JunctionView
          candidate={current.candidate}
          fullscreen={false}
          layout="top_bottom"
          onFullscreen={() => undefined}
          onPeekMap={() => undefined}
          sceneRequest={current.geometry}
          vehicleDistanceAlong={Number.isFinite(vehicleDistance) ? vehicleDistance : null}
          initialDistance={Number.isFinite(initialDistance) ? initialDistance : 120}
        />
      </div>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <UserPreferencesProvider>
          <MapPreferencesProvider>
            <Harness />
          </MapPreferencesProvider>
        </UserPreferencesProvider>
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
)
