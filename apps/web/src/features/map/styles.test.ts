import { describe, expect, it } from 'vitest'
import mercedesJson from './styles/mercedes2013.json'
import darkJson from './styles/dark.json'
import satelliteJson from './styles/satellite.json'

type TestStyle = {
  version: number
  glyphs?: string
  sources: Record<string, unknown>
  layers: Array<Record<string, any>>
  sky?: unknown
  light?: unknown
}

const mercedes = mercedesJson as unknown as TestStyle
const dark = darkJson as unknown as TestStyle
const satellite = satelliteJson as unknown as TestStyle

const styles: Array<[string, TestStyle]> = [
  ['mercedes', mercedes],
  ['dark', dark],
  ['satellite', satellite],
]

function layer(style: TestStyle, id: string) {
  return style.layers.find((item) => item.id === id)
}

function paint(style: TestStyle, id: string) {
  return (layer(style, id)?.paint ?? {}) as Record<string, unknown>
}

function layout(style: TestStyle, id: string) {
  return (layer(style, id)?.layout ?? {}) as Record<string, unknown>
}

describe('estilos del mapa', () => {
  it.each(styles)('%s es un estilo MapLibre válido con cielo, luz y Noto Sans', (_, style) => {
    expect(style.version).toBe(8)
    expect(style.glyphs).toContain('fonts')
    expect(JSON.stringify(style.layers)).toContain('Noto Sans')
    expect(style.sources.openmaptiles).toBeTruthy()
    expect(layer(style, 'route')).toBeTruthy()
    expect(layer(style, 'route-glow')).toBeTruthy()
    expect(layer(style, 'topographic-hillshade')).toBeTruthy()
    expect(style.sky).toBeTruthy()
    expect(style.light).toBeTruthy()
  })

  it('Mercedes usa la paleta clara y la ruta ámbar con halo', () => {
    expect(paint(mercedes, 'background')['background-color']).toBe('#e8e6df')
    expect(paint(mercedes, 'route')['line-color']).toBe('#ffd60a')
    expect(paint(mercedes, 'route-glow')['line-color']).toBe('#f2c200')
    expect(paint(mercedes, 'water')['fill-color']).toBe('#9fc4d4')
    expect(paint(mercedes, 'water-outline')['line-color']).toBe('#7fa9bc')
  })

  it('Mercedes pone principal, secundaria y terciaria en amarillo y las menores en gris', () => {
    expect(paint(mercedes, 'road-major')['line-color']).toBe('#f2c200')
    expect(paint(mercedes, 'road-secondary')['line-color']).toBe('#e0b400')
    expect(paint(mercedes, 'road-tertiary')['line-color']).toBe('#d4a700')
    expect(JSON.stringify(paint(mercedes, 'road-minor')['line-color'])).toContain(
      '#c7c7c7',
    )
    expect(JSON.stringify(paint(mercedes, 'road-minor')['line-color'])).toContain(
      '#dcdcdc',
    )
  })

  it('Noche usa la paleta profunda y la misma jerarquía amarilla', () => {
    expect(paint(dark, 'background')['background-color']).toBe('#051425')
    expect(paint(dark, 'water')['fill-color']).toBe('#07243a')
    expect(paint(dark, 'road-major')['line-color']).toBe('#f2c200')
    expect(paint(dark, 'road-secondary')['line-color']).toBe('#e0b400')
    expect(paint(dark, 'road-tertiary')['line-color']).toBe('#d4a700')
    expect(JSON.stringify(paint(dark, 'road-minor')['line-color'])).toContain(
      '#4a5b6b',
    )
  })

  it('las etiquetas de vía se dividen por jerarquía y son más grandes', () => {
    for (const id of [
      'road-label-major',
      'road-label-secondary',
      'road-label-tertiary',
      'road-label-minor',
    ]) {
      expect(layer(mercedes, id)).toBeTruthy()
      expect(layer(dark, id)).toBeTruthy()
    }

    expect(layer(mercedes, 'road-label-major')?.minzoom).toBe(10.5)
    expect(layout(mercedes, 'road-label-major')['text-font']).toEqual([
      'Noto Sans Bold',
    ])
    expect(
      JSON.stringify(layout(mercedes, 'road-label-major')['text-size']),
    ).toContain('18')
    expect(
      JSON.stringify(layout(mercedes, 'road-label-minor')['text-size']),
    ).toContain('15')
  })

  it('los edificios tienen relleno, contorno y extrusión', () => {
    for (const style of [mercedes, dark]) {
      expect(layer(style, 'building')?.type).toBe('fill')
      expect(layer(style, 'building-outline')?.type).toBe('line')
      expect(layer(style, 'building-3d')?.type).toBe('fill-extrusion')
      expect(
        paint(style, 'building-3d')['fill-extrusion-vertical-gradient'],
      ).toBe(true)
    }
  })

  it('Noche y Satélite tienen fondos propios', () => {
    expect(paint(dark, 'background')['background-color']).toBe('#051425')
    expect(layer(satellite, 'satellite')?.type).toBe('raster')
    expect(paint(satellite, 'background')['background-color']).toBe('#051425')
  })
})
