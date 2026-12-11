import { describe, expect, it } from 'vitest'
import type { StyleSpecification } from 'maplibre-gl'
import mercedes from './styles/mercedes2013.json'
import dark from './styles/dark.json'
import satellite from './styles/satellite.json'

const styles: Array<[string, StyleSpecification]> = [
  ['mercedes', mercedes as StyleSpecification],
  ['dark', dark as StyleSpecification],
  ['satellite', satellite as StyleSpecification],
]

describe('estilos del mapa', () => {
  it.each(styles)('%s es un estilo MapLibre válido con etiquetas Noto Sans', (_, style) => {
    expect(style.version).toBe(8)
    expect(style.glyphs).toContain('fonts')
    expect(JSON.stringify(style.layers)).toContain('Noto Sans')
    expect(style.sources.openmaptiles).toBeTruthy()
    expect(style.layers.some((layer) => layer.id === 'route')).toBe(true)
    expect(style.layers.some((layer) => layer.id === 'topographic-hillshade')).toBe(true)
  })

  it('Mercedes usa los colores pedidos', () => {
    const background = mercedes.layers.find((layer) => layer.id === 'background')
    expect(background?.paint?.['background-color']).toBe('#e8e6df')

    const route = mercedes.layers.find((layer) => layer.id === 'route')
    expect(route?.paint?.['line-color']).toBe('#f2c200')

    const water = mercedes.layers.find((layer) => layer.id === 'water')
    expect(water?.paint?.['fill-color']).toBe('#a8c5d4')
  })

  it('Mercedes usa amarillo en las vías principales y gris en las demás', () => {
    expect(
      mercedes.layers.find((layer) => layer.id === 'road-major')?.paint?.[
        'line-color'
      ],
    ).toBe('#f2c200')
    expect(
      mercedes.layers.find((layer) => layer.id === 'road-secondary')?.paint?.[
        'line-color'
      ],
    ).toBe('#c7c7c7')
    expect(
      mercedes.layers.find((layer) => layer.id === 'road-minor')?.paint?.[
        'line-color'
      ],
    ).toBe('#dcdcdc')
  })

  it('Noche y Satélite tienen fondos propios', () => {
    expect(dark.layers.find((layer) => layer.id === 'background')?.paint).toMatchObject({
      'background-color': '#0b1a2b',
    })
    expect(
      satellite.layers.find((layer) => layer.id === 'satellite')?.type,
    ).toBe('raster')
  })
})
