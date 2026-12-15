import { renderManeuver3D } from './renderer'
import { MANEUVER_3D_SCENARIOS } from './samples'
import type {
  ManeuverVectorData,
  RenderResult,
  Scenario,
  TerrainData,
} from './types'

type HarnessState = {
  done: boolean
  results: Array<{
    id: string
    stats?: RenderResult['stats']
    terrain?: {
      source: string
      tilesLoaded: number
      min: number
      max: number
    }
    error?: string
  }>
}

declare global {
  interface Window {
    __maneuver3dState?: HarnessState
  }
}

const state: HarnessState = { done: false, results: [] }
window.__maneuver3dState = state

const app = document.getElementById('app')
if (!app) throw new Error('Falta el contenedor del banco de pruebas')

async function resolveVectors(
  scenario: Scenario,
): Promise<ManeuverVectorData> {
  if (scenario.vectors) return scenario.vectors
  const { fetchManeuverVectors } = await import('./vectorTiles')
  return fetchManeuverVectors(scenario.geometry, {
    marginMeters: 190,
    zoom: 14,
  })
}

async function resolveTerrain(
  scenario: Scenario,
): Promise<TerrainData | null> {
  if (scenario.terrain !== undefined) return scenario.terrain
  if (scenario.source !== 'tiles') return null
  try {
    const { fetchManeuverTerrain } = await import('./terrain')
    return await fetchManeuverTerrain(scenario.geometry, {
      marginMeters: 240,
      zoom: 14,
    })
  } catch (error) {
    console.warn('No se pudo cargar el DEM; se usa terreno plano.', error)
    return null
  }
}

function summarizeTerrain(terrain: TerrainData | null) {
  if (!terrain) {
    return { source: 'flat', tilesLoaded: 0, min: 0, max: 0 }
  }
  let min = Number.POSITIVE_INFINITY
  let max = Number.NEGATIVE_INFINITY
  for (const value of terrain.elevations) {
    if (value < min) min = value
    if (value > max) max = value
  }
  return {
    source: terrain.source,
    tilesLoaded: terrain.tilesLoaded ?? 0,
    min: Number.isFinite(min) ? min : 0,
    max: Number.isFinite(max) ? max : 0,
  }
}

async function run() {
  for (const scenario of MANEUVER_3D_SCENARIOS) {
    const card = document.createElement('article')
    card.className = 'card'
    card.dataset.scenario = scenario.id

    const title = document.createElement('h2')
    title.textContent = scenario.title
    const subtitle = document.createElement('p')
    subtitle.textContent = scenario.subtitle
    const frame = document.createElement('div')
    frame.className = 'frame'
    frame.dataset.testid = `frame-${scenario.id}`
    const status = document.createElement('div')
    status.className = 'status'
    status.textContent = 'Preparando escena…'
    const stats = document.createElement('pre')
    stats.className = 'stats'

    frame.append(status)
    card.append(title, subtitle, frame, stats)
    app!.append(card)

    try {
      const [vectors, terrain] = await Promise.all([
        resolveVectors(scenario),
        resolveTerrain(scenario),
      ])
      const themeOverride = new URLSearchParams(window.location.search).get(
        'theme',
      )
      const result = renderManeuver3D(
        scenario.geometry,
        vectors,
        {
          width: 640,
          height: 640,
          pixelRatio: 2,
          ...scenario.options,
          ...(themeOverride === 'diorama' || themeOverride === 'infra'
            ? { theme: themeOverride }
            : {}),
        },
        { terrain },
      )
      const image = document.createElement('img')
      image.src = result.dataUrl
      image.alt = scenario.title
      status.remove()
      frame.append(image)
      stats.textContent = JSON.stringify(
        {
          source: scenario.source,
          tilesLoaded: vectors.tilesLoaded ?? 0,
          vectorRoads: vectors.roads.length,
          vectorBuildings: vectors.buildings.length,
          vectorAreas: vectors.areas.length,
          vectorWaterways: vectors.waterways?.length ?? 0,
          terrain: summarizeTerrain(terrain),
          ...result.stats,
        },
        null,
        2,
      )
      state.results.push({
        id: scenario.id,
        stats: result.stats,
        terrain: summarizeTerrain(terrain),
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      status.textContent = `Error: ${message}`
      state.results.push({ id: scenario.id, error: message })
    }
  }
  state.done = true
}

void run()
