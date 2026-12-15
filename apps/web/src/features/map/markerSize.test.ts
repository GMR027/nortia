import { describe, expect, it } from 'vitest'
import {
  MAP_MARKER_SIZE_DEFAULT,
  MAP_MARKER_SIZE_MAX,
  MAP_MARKER_SIZE_MIN,
  normalizeMapMarkerSize,
} from './markerSize'

describe('tamaño de marcadores del mapa', () => {
  it('usa 1.0 por defecto y limpia valores inválidos', () => {
    expect(MAP_MARKER_SIZE_DEFAULT).toBe(1)
    expect(normalizeMapMarkerSize(undefined)).toBe(1)
    expect(normalizeMapMarkerSize(null)).toBe(1)
    expect(normalizeMapMarkerSize('')).toBe(1)
    expect(normalizeMapMarkerSize('grande')).toBe(1)
    expect(normalizeMapMarkerSize(Number.NaN)).toBe(1)
  })

  it('redondea a décimas y respeta los límites de 0.5× a 2.0×', () => {
    expect(normalizeMapMarkerSize(1.26)).toBe(1.3)
    expect(normalizeMapMarkerSize('1.48')).toBe(1.5)
    expect(normalizeMapMarkerSize(0.1)).toBe(MAP_MARKER_SIZE_MIN)
    expect(normalizeMapMarkerSize(9)).toBe(MAP_MARKER_SIZE_MAX)
  })
})
