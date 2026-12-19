import { describe, expect, it } from 'vitest'
import mercedesStyle from './styles/mercedes2013.json'
import darkStyle from './styles/dark.json'
import {
  applyMapColorProfile,
  createEmptyMapColorProfile,
  defaultColorFor,
  mapColorProfileKey,
  normalizeHexColor,
  normalizeMapColorProfile,
  normalizeMapColorProfileList,
  poiMarkerColorsFor,
  routeColorForProfile,
} from './mapStyleProfiles'

function layerPaints(style: unknown) {
  const layers = (style as { layers: Array<{ id: string; paint?: Record<string, unknown> }> }).layers
  return new Map(layers.map((layer) => [layer.id, layer.paint ?? {}]))
}

describe('map color profiles', () => {
  it('keeps base style untouched without profile or tokens', () => {
    const empty = createEmptyMapColorProfile('Base', 'mercedes')
    expect(applyMapColorProfile(mercedesStyle as never, null)).toBe(mercedesStyle)
    expect(applyMapColorProfile(mercedesStyle as never, empty)).toBe(mercedesStyle)
  })

  it('applies guided tokens to expected layers without mutating base', () => {
    const profile = normalizeMapColorProfile({
      id: 'p1',
      name: 'Atardecer',
      baseStyle: 'mercedes',
      tokens: {
        background: '#112233',
        water: '#445566',
        building: '#778899',
        roadMajor: '#ff0000',
        roadMinor: '#00ff00',
        labelHalo: '#abcdef',
        route: '#123456',
      },
    })
    expect(profile).not.toBeNull()
    const styled = applyMapColorProfile(mercedesStyle as never, profile)
    const paints = layerPaints(styled)
    expect(paints.get('background')?.['background-color']).toBe('#112233')
    expect(paints.get('water')?.['fill-color']).toBe('#445566')
    expect(paints.get('building')?.['fill-color']).toBe('#778899')
    expect(paints.get('building-3d')?.['fill-extrusion-color']).toBe('#778899')
    expect(paints.get('road-major')?.['line-color']).toBe('#FF0000')
    expect(paints.get('road-minor')?.['line-color']).toBe('#00FF00')
    expect(paints.get('place-city')?.['text-halo-color']).toBe('#ABCDEF')
    expect(paints.get('route')?.['line-color']).toBe('#123456')
    expect(routeColorForProfile(profile)).toBe('#123456')
    const basePaints = layerPaints(mercedesStyle)
    expect(basePaints.get('background')?.['background-color']).toBe('#e8e6df')
  })

  it('normalizes invalid tokens and removes values equal to defaults', () => {
    const profile = normalizeMapColorProfile({
      id: 'p1',
      name: '  Claro  ',
      baseStyle: 'mercedes',
      tokens: {
        background: '#e8e6df',
        water: '#abc',
        unknown: '#123456',
        boundary: 'nope',
      },
    })
    expect(profile?.name).toBe('Claro')
    expect(profile?.tokens).toEqual({ water: '#AABBCC' })
    expect(normalizeHexColor('#fff')).toBe('#FFFFFF')
    expect(normalizeHexColor('red')).toBeNull()
    expect(defaultColorFor('dark', 'background')).toBe('#051425')
  })

  it('rejects invalid profiles and deduplicates ids', () => {
    const list = normalizeMapColorProfileList([
      { id: 'a', name: 'A', baseStyle: 'mercedes', tokens: {} },
      { id: 'a', name: 'Duplicado', baseStyle: 'mercedes', tokens: {} },
      { id: 'b', name: '', baseStyle: 'dark', tokens: {} },
      { id: 'c', name: 'C', baseStyle: 'dark', tokens: { water: '#112233' } },
    ])
    expect(list.map((item) => item.id)).toEqual(['a', 'c'])
    expect(normalizeMapColorProfile(null)).toBeNull()
    expect(mapColorProfileKey(list[1])).toContain('water=#112233')
  })


  it('customizes POI marker colors from profile tokens', () => {
    const profile = normalizeMapColorProfile({
      id: 'markers',
      name: 'Marcadores neón',
      baseStyle: 'dark',
      tokens: {
        markerBackground: '#221133',
        markerBorder: '#ff8800',
        markerIcon: '#00ffcc',
      },
    })
    expect(profile).not.toBeNull()
    expect(poiMarkerColorsFor(profile)).toEqual({
      background: '#221133',
      border: '#FF8800',
      icon: '#00FFCC',
    })
    expect(poiMarkerColorsFor(null)).toEqual({
      background: '#0B1A2B',
      border: '#F2C200',
      icon: '#F2C200',
    })
  })

  it('works on the dark base too', () => {
    const profile = normalizeMapColorProfile({
      id: 'dark1',
      name: 'Noche azul',
      baseStyle: 'dark',
      tokens: { roadMajor: '#FF00AA' },
    })
    const styled = applyMapColorProfile(darkStyle as never, profile)
    expect(layerPaints(styled).get('road-major')?.['line-color']).toBe('#FF00AA')
  })
})
