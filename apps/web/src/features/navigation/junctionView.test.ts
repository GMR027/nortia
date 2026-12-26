import { describe, expect, it } from 'vitest'
import type { NavigationManeuver, NavigationProgress } from './navigation'
import {
  DEFAULT_JUNCTION_VIEW_SETTINGS,
  JUNCTION_TRIGGER_CHECK_INTERVAL_MS,
  isComplexManeuver,
  isJunctionInRange,
  isRenderableManeuver,
  junctionControlVisibility,
  junctionDirectionForManeuver,
  junctionDisplayMs,
  junctionSettingsEqual,
  laneDirections,
  laneGuidance,
  laneState,
  parseJunctionViewSettings,
  resolveJunctionCandidate,
  resolveJunctionLayout,
  type JunctionViewSettings,
} from './junctionView'

function maneuver(overrides: Partial<NavigationManeuver> = {}): NavigationManeuver {
  return {
    id: '0-1-10',
    type: 10,
    instruction: 'Gira a la derecha.',
    verbal: 'Gira a la derecha.',
    legIndex: 0,
    beginIndex: 10,
    endIndex: 12,
    beginDistance: 180,
    endDistance: 220,
    time: 30,
    ...overrides,
  }
}

function progress(
  nextManeuver: NavigationManeuver | null,
  distanceAlong = 0,
): NavigationProgress {
  return {
    position: { lat: 24.1426, lng: -110.3128 },
    heading: 0,
    distanceAlong,
    distanceFromRoute: 0,
    progress: 0.1,
    legIndex: 0,
    currentManeuver: null,
    nextManeuver,
    followingManeuver: null,
    distanceToNext: nextManeuver
      ? Math.max(0, nextManeuver.beginDistance - distanceAlong)
      : 0,
    remainingDistance: 1_000,
    remainingTime: 120,
    distanceToDestination: 1_000,
    eta: new Date(),
    arrived: false,
  }
}

function settings(
  overrides: Partial<JunctionViewSettings> = {},
): JunctionViewSettings {
  return { ...DEFAULT_JUNCTION_VIEW_SETTINGS, ...overrides }
}

describe('vista de maniobra', () => {
  it('reconoce las maniobras complejas del prompt', () => {
    expect(JUNCTION_TRIGGER_CHECK_INTERVAL_MS).toBe(500)

    for (const type of [17, 18, 19, 20, 21, 25, 26, 27]) {
      expect(isComplexManeuver(type)).toBe(true)
    }

    expect(isComplexManeuver(10)).toBe(false)
    expect(isComplexManeuver(15)).toBe(false)
  })

  it('no muestra inicio, destino ni continuar recto', () => {
    expect(isRenderableManeuver(1)).toBe(false)
    expect(isRenderableManeuver(4)).toBe(false)
    expect(isRenderableManeuver(8)).toBe(false)
    expect(isRenderableManeuver(10)).toBe(true)
    expect(isRenderableManeuver(26)).toBe(true)
  })

  it('respeta todas, complejas y manual', () => {
    const turn = maneuver({ type: 10, beginDistance: 180 })
    const roundabout = maneuver({
      id: '0-2-10',
      type: 26,
      beginDistance: 160,
      roundaboutExit: 2,
    })

    expect(
      resolveJunctionCandidate(
        progress(turn),
        [],
        settings({ trigger: 'all_maneuvers' }),
      )?.id,
    ).toContain('maneuver')
    expect(
      resolveJunctionCandidate(
        progress(turn),
        [],
        settings({ trigger: 'complex_only' }),
      ),
    ).toBeNull()
    expect(
      resolveJunctionCandidate(
        progress(roundabout),
        [],
        settings({ trigger: 'complex_only' }),
      )?.kind,
    ).toBe('roundabout')
    expect(
      resolveJunctionCandidate(
        progress(turn),
        [],
        settings({ trigger: 'manual' }),
      )?.kind,
    ).toBe('turn')
  })

  it('aparece a la distancia configurada', () => {
    const turn = maneuver({ type: 10, beginDistance: 250 })

    expect(
      resolveJunctionCandidate(
        progress(turn),
        [],
        settings({ distanceM: 200 }),
      ),
    ).toBeNull()

    expect(
      resolveJunctionCandidate(
        progress(maneuver({ type: 10, beginDistance: 180 })),
        [],
        settings({ distanceM: 200 }),
      )?.distance,
    ).toBe(180)
  })

  it('da prioridad a un túnel o puente por el que ya pasamos', () => {
    const tunnel = {
      kind: 'tunnel' as const,
      beginIndex: 0,
      endIndex: 20,
      beginDistance: 0,
      endDistance: 300,
      name: 'Túnel El Caracol',
    }

    const result = resolveJunctionCandidate(
      progress(maneuver({ type: 10, beginDistance: 120 }), 50),
      [tunnel],
      settings({ trigger: 'all_maneuvers' }),
    )

    expect(result?.kind).toBe('tunnel')
    expect(result?.distance).toBe(250)
    expect(result?.distanceMode).toBe('inside')
  })

  it('elige el túnel próximo si está más cerca que la maniobra', () => {
    const bridge = {
      kind: 'bridge' as const,
      beginIndex: 5,
      endIndex: 10,
      beginDistance: 120,
      endDistance: 220,
    }

    const result = resolveJunctionCandidate(
      progress(maneuver({ type: 10, beginDistance: 300 })),
      [bridge],
      settings({ distanceM: 200 }),
    )

    expect(result?.kind).toBe('bridge')
    expect(result?.distance).toBe(120)
    expect(result?.distanceMode).toBe('ahead')
  })

  it('limpia valores inválidos y limita la distancia', () => {
    expect(parseJunctionViewSettings(null)).toEqual(
      DEFAULT_JUNCTION_VIEW_SETTINGS,
    )
    expect(
      parseJunctionViewSettings({
        mode: 'raro',
        layout: 'raro',
        trigger: 'raro',
        distanceM: 2_500,
        duration: 'raro',
      }),
    ).toEqual({
      ...DEFAULT_JUNCTION_VIEW_SETTINGS,
      distanceM: 1_000,
    })
    expect(
      parseJunctionViewSettings({
        mode: 'fullscreen',
        layout: 'side_by_side',
        trigger: 'manual',
        distanceM: 40,
        duration: '5s',
      }),
    ).toEqual({
      mode: 'fullscreen',
      layout: 'side_by_side',
      trigger: 'manual',
      distanceM: 100,
      duration: '5s',
    })
  })

  it('resuelve auto a arriba/abajo en móvil y lado a lado en escritorio', () => {
    expect(resolveJunctionLayout('auto', 390, 844)).toBe('top_bottom')
    expect(resolveJunctionLayout('auto', 844, 390)).toBe('side_by_side')
    expect(resolveJunctionLayout('auto', 1280, 720)).toBe('side_by_side')
    expect(resolveJunctionLayout('side_by_side', 390, 844)).toBe(
      'side_by_side',
    )
    expect(resolveJunctionLayout('top_bottom', 1280, 720)).toBe('top_bottom')
  })

  it('traduce las máscaras de carriles y sus estados', () => {
    expect(laneDirections(10)).toEqual(['left', 'straight'])
    expect(laneDirections(0)).toEqual([])

    expect(
      laneState({ directions: 10, active: 8 }, 15),
    ).toBe('recommended')
    expect(
      laneState({ directions: 10, valid: 8 }, 15),
    ).toBe('possible')
    expect(
      laneState({ directions: 10, valid: 0 }, 15),
    ).toBe('invalid')
    expect(laneState({ directions: 8 }, 15)).toBe('possible')
    expect(laneState({ directions: 2 }, 15)).toBe('invalid')
  })

  it('mantiene visible un túnel activo aunque quede lejos de la salida', () => {
    const inside = resolveJunctionCandidate(
      progress(maneuver({ type: 10, beginDistance: 900 }), 100),
      [
        {
          kind: 'tunnel',
          beginIndex: 0,
          endIndex: 100,
          beginDistance: 0,
          endDistance: 600,
        },
      ],
      settings({ distanceM: 200 }),
    )

    expect(inside?.distance).toBe(500)
    expect(inside ? isJunctionInRange(inside, 200) : false).toBe(true)
    expect(
      inside ? isJunctionInRange({ ...inside, distanceMode: 'ahead' }, 200) : true,
    ).toBe(false)
  })

  it('mapea direcciones y duración', () => {
    expect(junctionDirectionForManeuver(15)).toBe('left')
    expect(junctionDirectionForManeuver(10)).toBe('right')
    expect(junctionDirectionForManeuver(13)).toBe('uturn')
    expect(junctionDirectionForManeuver(17)).toBe('straight')
    expect(junctionDisplayMs('3s')).toBe(3_000)
    expect(junctionDisplayMs('5s')).toBe(5_000)
    expect(junctionDisplayMs('until_passed')).toBeNull()
  })

  it('oculta los controles que no aplican al modo o la activación', () => {
    expect(junctionControlVisibility(settings())).toEqual({
      layout: true,
      trigger: true,
      distance: true,
      duration: true,
    })

    expect(
      junctionControlVisibility(settings({ mode: 'fullscreen' })),
    ).toEqual({
      layout: false,
      trigger: true,
      distance: true,
      duration: true,
    })

    expect(
      junctionControlVisibility(settings({ trigger: 'manual' })),
    ).toEqual({
      layout: true,
      trigger: true,
      distance: false,
      duration: true,
    })

    expect(junctionControlVisibility(settings({ mode: 'off' }))).toEqual({
      layout: false,
      trigger: false,
      distance: false,
      duration: false,
    })
  })

  it('detecta si el borrador tiene cambios frente a lo guardado', () => {
    const saved = settings()
    expect(junctionSettingsEqual(saved, { ...saved })).toBe(true)
    expect(
      junctionSettingsEqual(saved, { ...saved, distanceM: saved.distanceM + 50 }),
    ).toBe(false)
    expect(
      junctionSettingsEqual(saved, { ...saved, mode: 'fullscreen' }),
    ).toBe(false)
  })
})

describe('laneGuidance', () => {
  it('resalta el sentido útil de cada carril y atenúa el resto', () => {
    expect(
      laneGuidance(
        [
          { directions: 8 },
          { directions: 2 | 64, valid: 64 },
          { directions: 64, valid: 64, active: 64 },
        ],
        10,
      ),
    ).toEqual([
      { state: 'invalid', main: 'left', others: [] },
      { state: 'possible', main: 'right', others: ['straight'] },
      { state: 'recommended', main: 'right', others: [] },
    ])
  })
})
