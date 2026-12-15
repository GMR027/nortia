import { describe, expect, it } from 'vitest'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { applyImmersive3DStyle } from './immersiveStyle'

type FakeLayer = { id: string; type?: string }

function createFakeMap() {
  const layers = new Map<string, FakeLayer>([
    ['background', { id: 'background', type: 'background' }],
    ['building-3d', { id: 'building-3d', type: 'fill-extrusion' }],
    ['boundary', { id: 'boundary', type: 'line' }],
    ['road-tertiary', { id: 'road-tertiary', type: 'line' }],
  ])
  const paints = new Map<string, unknown>([
    ['background:background-color', '#051425'],
    ['building-3d:fill-extrusion-color', '#1d2b3d'],
    ['building-3d:fill-extrusion-height', ['coalesce', ['get', 'render_height'], 6]],
    ['building-3d:fill-extrusion-opacity', 0.9],
    ['road-tertiary:line-color', '#4b5c6d'],
  ])
  const skies: unknown[] = []
  const lights: unknown[] = []

  const map = {
    getLayer: (id: string) => layers.get(id),
    getPaintProperty: (id: string, property: string) =>
      paints.get(`${id}:${property}`),
    setPaintProperty: (id: string, property: string, value: unknown) => {
      paints.set(`${id}:${property}`, value)
    },
    addLayer: (layer: { id: string; type?: string }) => {
      layers.set(layer.id, { id: layer.id, type: layer.type })
    },
    removeLayer: (id: string) => {
      layers.delete(id)
    },
    getStyle: () => ({ layers: [...layers.values()] }),
    setSky: (sky: unknown) => {
      skies.push(sky)
      return true
    },
    setLight: (light: unknown) => {
      lights.push(light)
    },
  }

  return { map: map as unknown as MapLibreMap, layers, paints, skies, lights }
}

describe('estilo inmersivo', () => {
  it('aplica contraste, techos y atmósfera al activarse', () => {
    const { map, layers, paints, skies } = createFakeMap()

    applyImmersive3DStyle(map, 'dark', true)

    expect(layers.has('building-3d-roof')).toBe(true)
    expect(paints.get('background:background-color')).toBe('#07182b')
    expect(paints.get('building-3d:fill-extrusion-color')).toBe('#243a55')
    expect(paints.get('road-tertiary:line-color')).toBe('#5f7488')
    expect(skies.at(-1)).toMatchObject({ 'sky-color': '#061427' })
  })

  it('restaura el estilo original y quita los techos al apagarse', () => {
    const { map, layers, paints, skies } = createFakeMap()

    applyImmersive3DStyle(map, 'dark', true)
    applyImmersive3DStyle(map, 'dark', false)

    expect(layers.has('building-3d-roof')).toBe(false)
    expect(paints.get('background:background-color')).toBe('#051425')
    expect(paints.get('building-3d:fill-extrusion-color')).toBe('#1d2b3d')
    expect(paints.get('road-tertiary:line-color')).toBe('#4b5c6d')
    expect(skies.at(-1)).toMatchObject({ 'sky-color': '#020b16' })
  })
})
