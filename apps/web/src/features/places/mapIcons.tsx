import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Bookmark, CloudUpload, Star } from 'lucide-react'
import { getPOIIcon } from '../pois/icons'

export type SavedPlaceMarkerVariant = 'favorite' | 'normal' | 'pending'

export type SavedPlaceIconColors = {
  background: string
  border: string
  icon: string
}

const DEFAULT_COLORS: SavedPlaceIconColors = {
  background: '#0b1a2b',
  border: '#f2c200',
  icon: '#f4f1e8',
}

export const SAVED_PLACE_SOURCE_ID = 'nortia-saved-places'
export const SAVED_PLACE_LAYER_ID = 'nortia-saved-place-markers'

export function savedPlaceIconId(
  variant: SavedPlaceMarkerVariant,
  categoryKey?: string | null,
): string {
  return categoryKey
    ? `saved-place-${variant}-${categoryKey}`
    : `saved-place-${variant}`
}

function innerSvg(markup: string): string {
  return markup.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '')
}

function fallbackIconMarkup(
  variant: SavedPlaceMarkerVariant,
  size: number,
): string {
  const Icon =
    variant === 'favorite' ? Star : variant === 'pending' ? CloudUpload : Bookmark

  return innerSvg(
    renderToStaticMarkup(
      createElement(Icon, {
        size,
        strokeWidth: 2.2,
      }),
    ),
  )
}

function categoryIconMarkup(icon: string, size: number): string {
  const Icon = getPOIIcon(icon)
  return innerSvg(
    renderToStaticMarkup(
      createElement(Icon, {
        size,
        strokeWidth: 2.2,
      }),
    ),
  )
}

/**
 * Crea el marcador del mapa para un lugar guardado.
 * Dorado para favoritos; navy para el resto; borde punteado si falta subirlo.
 * Si el lugar tiene categoría, usa el icono de esa categoría.
 */
export function createSavedPlaceIcon(
  variant: SavedPlaceMarkerVariant,
  size = 36,
  icon?: string | null,
  colors: SavedPlaceIconColors = DEFAULT_COLORS,
): string {
  const favorite = variant === 'favorite'
  const pending = variant === 'pending'
  const inner = icon
    ? categoryIconMarkup(icon, 18)
    : fallbackIconMarkup(variant, 18)
  const background = favorite ? colors.border : colors.background
  const foreground = favorite
    ? colors.background
    : pending
      ? colors.border
      : icon
        ? colors.icon
        : DEFAULT_COLORS.icon

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 36 36">` +
    `<circle cx="18" cy="18" r="15" fill="${background}" ` +
    `stroke="${colors.border}" stroke-width="${pending ? 2.5 : 2}" ` +
    `${pending ? 'stroke-dasharray="4 3"' : ''}/>` +
    `<g transform="translate(9 9)" fill="none" stroke="${foreground}" ` +
    'stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
    inner +
    '</g></svg>'

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

function drawImageCover(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  centerX: number,
  centerY: number,
  diameter: number,
): void {
  const width = image.naturalWidth || image.width
  const height = image.naturalHeight || image.height
  if (!width || !height) return

  const scale = Math.max(diameter / width, diameter / height)
  const drawWidth = width * scale
  const drawHeight = height * scale

  context.drawImage(
    image,
    centerX - drawWidth / 2,
    centerY - drawHeight / 2,
    drawWidth,
    drawHeight,
  )
}

/**
 * Dibuja el marcador con la imagen personalizada recortada en círculo.
 * El borde dorado grueso indica favorito y el punteado, pendiente de subir.
 */
export function createSavedPlaceImageIcon(
  variant: SavedPlaceMarkerVariant,
  image: HTMLImageElement,
  size = 36,
  colors: SavedPlaceIconColors = DEFAULT_COLORS,
): string {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d')
  if (!context) return ''

  const favorite = variant === 'favorite'
  const pending = variant === 'pending'
  context.scale(size / 36, size / 36)

  context.beginPath()
  context.arc(18, 18, 15, 0, Math.PI * 2)
  context.closePath()
  context.fillStyle = favorite ? colors.border : colors.background
  context.fill()

  context.save()
  context.beginPath()
  context.arc(18, 18, 13.5, 0, Math.PI * 2)
  context.closePath()
  context.clip()
  drawImageCover(context, image, 18, 18, 27)
  context.restore()

  context.beginPath()
  context.arc(18, 18, 15, 0, Math.PI * 2)
  context.lineWidth = favorite ? 3 : pending ? 2.5 : 2
  context.strokeStyle = colors.border
  if (pending) context.setLineDash([4, 3])
  context.stroke()
  context.setLineDash([])

  try {
    return canvas.toDataURL('image/png')
  } catch {
    return ''
  }
}
