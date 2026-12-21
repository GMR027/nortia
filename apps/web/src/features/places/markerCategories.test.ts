import { describe, expect, it } from 'vitest'
import {
  buildPlaceMarkerImagePath,
  MAX_PLACE_MARKER_NAME_LENGTH,
  MAX_PLACE_MARKERS,
} from './markerCategories'

describe('marcadores personales de lugares', () => {
  it('guarda la imagen en la carpeta privada del dueño', () => {
    expect(
      buildPlaceMarkerImagePath('user-1', 'marker-1', 'file-1'),
    ).toBe('user-1/place-markers/marker-1-file-1.png')
    expect(buildPlaceMarkerImagePath('user-1', 'marker-1')).toMatch(
      /^user-1\/place-markers\/marker-1-[0-9a-f-]+\.png$/,
    )
  })

  it('limita el nombre a 40 caracteres y la cuenta a 50 marcadores', () => {
    expect(MAX_PLACE_MARKER_NAME_LENGTH).toBe(40)
    expect(MAX_PLACE_MARKERS).toBe(50)
  })
})
