import { describe, expect, it } from 'vitest'
import {
  createSavedPlaceIcon,
  savedPlaceIconId,
  type SavedPlaceIconColors,
} from './mapIcons'

const PREFIX = 'data:image/svg+xml;charset=utf-8,'

function decodeSvg(dataUrl: string): string {
  expect(dataUrl.startsWith(PREFIX)).toBe(true)
  return decodeURIComponent(dataUrl.slice(PREFIX.length))
}

const COLORS: SavedPlaceIconColors = {
  background: '#112233',
  border: '#445566',
  icon: '#778899',
}

describe('iconos de lugares guardados', () => {
  it('genera un id distinto cuando el lugar tiene categoría', () => {
    expect(savedPlaceIconId('normal')).toBe('saved-place-normal')
    expect(savedPlaceIconId('favorite', 'cat-1')).toBe(
      'saved-place-favorite-cat-1',
    )
    expect(savedPlaceIconId('pending', 'personal-abc')).toBe(
      'saved-place-pending-personal-abc',
    )
  })

  it('usa el icono de la categoría en lugar del icono genérico', () => {
    const fallback = decodeSvg(
      createSavedPlaceIcon('normal', 72, null, COLORS),
    )
    const withIcon = decodeSvg(
      createSavedPlaceIcon('normal', 72, 'binoculars', COLORS),
    )

    expect(withIcon).toContain('<circle')
    expect(withIcon).toContain('fill="#112233"')
    expect(withIcon).toContain('stroke="#445566"')
    expect(withIcon).toContain('stroke="#778899"')
    expect(withIcon).not.toBe(fallback)
  })

  it('mantiene los estilos de favorito y pendiente con el perfil activo', () => {
    const favorite = decodeSvg(
      createSavedPlaceIcon('favorite', 36, 'fuel', COLORS),
    )
    const pending = decodeSvg(
      createSavedPlaceIcon('pending', 36, 'fuel', COLORS),
    )

    expect(favorite).toContain('fill="#445566"')
    expect(favorite).toContain('stroke-width="2"')
    expect(favorite).not.toContain('stroke-dasharray')
    expect(pending).toContain('stroke-dasharray="4 3"')
    expect(pending).toContain('stroke-width="2.5"')
  })
})
