import { describe, expect, it } from 'vitest'
import { buildManeuverStyle } from './maneuverStyle'

type LooseLayer = {
  id: string
  type: string
  paint?: Record<string, unknown>
  maxzoom?: number
}

describe('estilo de captura de maniobra', () => {
  it('conserva los nombres de vialidades y quita el resto de símbolos y 3D', () => {
    const style = buildManeuverStyle(true) as unknown as {
      layers: LooseLayer[]
    }
    const types = new Set(style.layers.map((layer) => layer.type))
    const ids = style.layers.map((layer) => layer.id)
    const symbolIds = style.layers
      .filter((layer) => layer.type === 'symbol')
      .map((layer) => layer.id)

    expect(types.has('fill-extrusion')).toBe(false)
    expect(types.has('hillshade')).toBe(false)
    expect(symbolIds.sort()).toEqual([
      'road-label-major',
      'road-label-minor',
      'road-label-secondary',
      'road-label-tertiary',
    ])
    expect(ids).not.toContain('boundary')
    expect(ids).not.toContain('place-city')
    expect(ids).toContain('water')
    expect(ids).toContain('building')
    expect(ids).toContain('road-major')
  })

  it('ensancha la vialidad frente al estilo base', () => {
    const style = buildManeuverStyle(true) as unknown as {
      layers: LooseLayer[]
    }
    const major = style.layers.find((layer) => layer.id === 'road-major')
    const minor = style.layers.find((layer) => layer.id === 'road-minor')

    expect(JSON.stringify(major?.paint?.['line-width'])).toContain('17')
    expect(JSON.stringify(minor?.paint?.['line-width'])).toContain('13')
    expect(major?.paint?.['line-color']).toBe('#fffefa')
    expect(minor?.paint?.['line-color']).toBe('#fffefa')
  })

  it('mantiene visibles las manzanas y usa la paleta Mercedes', () => {
    const style = buildManeuverStyle(true) as unknown as {
      layers: LooseLayer[]
    }
    const background = style.layers.find((layer) => layer.id === 'background')
    const building = style.layers.find((layer) => layer.id === 'building')
    const residential = style.layers.find(
      (layer) => layer.id === 'residential',
    )

    expect(background?.paint?.['background-color']).toBe('#edf0ed')
    expect(JSON.stringify(building?.paint?.['fill-color'])).toContain(
      'render_height',
    )
    expect(building?.paint?.['fill-opacity']).toBe(0.94)
    expect(residential?.maxzoom).toBeUndefined()
  })

  it('añade sombras planas para edificios y jerarquía de calles', () => {
    const style = buildManeuverStyle(true) as unknown as {
      layers: LooseLayer[]
    }
    const buildingShadow = style.layers.find(
      (layer) => layer.id === 'maneuver-building-shadow',
    )
    const majorRoadShadow = style.layers.find(
      (layer) => layer.id === 'maneuver-road-major-casing-shadow',
    )
    const laneGuide = style.layers.find(
      (layer) => layer.id === 'maneuver-road-major-lane-guide',
    )

    expect(buildingShadow?.type).toBe('fill')
    expect(buildingShadow?.paint?.['fill-translate']).toEqual([1.8, 3])
    expect(majorRoadShadow?.type).toBe('line')
    expect(majorRoadShadow?.paint?.['line-blur']).toBe(2)
    expect(laneGuide?.paint?.['line-dasharray']).toEqual([2.4, 4.8])
  })

  it('de noche usa fondo oscuro, calles visibles y textos claros', () => {
    const day = buildManeuverStyle(true) as unknown as { layers: LooseLayer[] }
    const night = buildManeuverStyle(true, true) as unknown as {
      layers: LooseLayer[]
    }
    const paint = (id: string) =>
      night.layers.find((layer) => layer.id === id)?.paint

    expect(night.layers.map((layer) => layer.id)).toEqual(
      day.layers.map((layer) => layer.id),
    )
    expect(paint('background')?.['background-color']).toBe('#0a1a2b')
    expect(paint('road-major')?.['line-color']).toBe('#53677c')
    expect(paint('road-label-major')?.['text-color']).toBe('#eef4fb')
    expect(paint('road-label-major')?.['text-halo-color']).toBe('#08182a')
    // Ningún color claro del estilo de día debe quedarse en la escena.
    expect(JSON.stringify(night.layers)).not.toMatch(/#fffefa|#edf0ed|#ffffff/)
  })
})
