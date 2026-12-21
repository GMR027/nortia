import { createElement, type ComponentType } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  Banknote,
  BedDouble,
  Binoculars,
  Fuel,
  Hospital,
  Landmark,
  MapPin,
  Pill,
  ShoppingCart,
  SquareParking,
  Trees,
  Utensils,
  Zap,
  type LucideProps,
} from 'lucide-react'

/**
 * Relaciona el nombre guardado en poi_categories.icon con un icono de lucide.
 * Si una categoría nueva no tiene icono, usamos el marcador genérico.
 */
export const POI_ICONS: Record<string, ComponentType<LucideProps>> = {
  fuel: Fuel,
  hospital: Hospital,
  landmark: Landmark,
  pill: Pill,
  utensils: Utensils,
  bed: BedDouble,
  'shopping-cart': ShoppingCart,
  banknote: Banknote,
  trees: Trees,
  binoculars: Binoculars,
  'square-parking': SquareParking,
  zap: Zap,
  'map-pin': MapPin,
}

export function getPOIIcon(icon: string): ComponentType<LucideProps> {
  return POI_ICONS[icon] ?? MapPin
}

/**
 * Convierte un icono de lucide en un SVG con fondo navy y borde amarillo.
 * MapLibre lo usa como imagen de la capa de lugares.
 */
export type POIIconColors = {
  background: string
  border: string
  icon: string
}

const DEFAULT_POI_COLORS: POIIconColors = {
  background: '#0B1A2B',
  border: '#F2C200',
  icon: '#F2C200',
}

export function createPOIIconDataUrl(
  icon: string,
  size = 32,
  colors: POIIconColors = DEFAULT_POI_COLORS,
): string {
  const Icon = getPOIIcon(icon)
  const markup = renderToStaticMarkup(
    createElement(Icon, {
      size: 16,
      strokeWidth: 2.4,
      color: colors.icon,
    }),
  )
  const inner = markup.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '')

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32">` +
    `<circle cx="16" cy="16" r="14.5" fill="${colors.background}" stroke="${colors.border}" stroke-width="2"/>` +
    `<g transform="translate(8 8) scale(0.6667)" fill="none" stroke="${colors.icon}" ` +
    'stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' +
    inner +
    '</g></svg>'

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}
