import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Bookmark, CloudUpload, Star } from 'lucide-react'

export type SavedPlaceMarkerVariant = 'favorite' | 'normal' | 'pending'

export const SAVED_PLACE_SOURCE_ID = 'nortia-saved-places'
export const SAVED_PLACE_LAYER_ID = 'nortia-saved-place-markers'

function iconMarkup(variant: SavedPlaceMarkerVariant, size: number): string {
  const Icon =
    variant === 'favorite' ? Star : variant === 'pending' ? CloudUpload : Bookmark

  return renderToStaticMarkup(
    createElement(Icon, {
      size,
      strokeWidth: 2.2,
      color:
        variant === 'favorite'
          ? '#0b1a2b'
          : variant === 'pending'
            ? '#f2c200'
            : '#f4f1e8',
      fill: variant === 'favorite' ? '#0b1a2b' : 'none',
    }),
  )
    .replace(/^<svg[^>]*>/, '')
    .replace(/<\/svg>$/, '')
}

/**
 * Crea el marcador del mapa para un lugar guardado.
 * Dorado para favoritos; navy para el resto; borde punteado si falta subirlo.
 */
export function createSavedPlaceIcon(
  variant: SavedPlaceMarkerVariant,
  size = 36,
): string {
  const inner = iconMarkup(variant, 18)
  const favorite = variant === 'favorite'
  const pending = variant === 'pending'

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 36 36">` +
    `<circle cx="18" cy="18" r="15" fill="${favorite ? '#f2c200' : '#0b1a2b'}" ` +
    `stroke="#f2c200" stroke-width="${pending ? 2.5 : 2}" ` +
    `${pending ? 'stroke-dasharray="4 3"' : ''}/>` +
    `<g transform="translate(9 9)" fill="none" stroke="${favorite ? '#0b1a2b' : pending ? '#f2c200' : '#f4f1e8'}" ` +
    'stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
    inner +
    '</g></svg>'

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}
