import type { StyleSpecification } from 'maplibre-gl'

/**
 * Lienzo vacío: todavía no hay tiles de La Paz.
 * Cuando generemos los tiles locales, este estilo apuntará a ellos.
 * En simple: es el "papel" del mapa, sin calles dibujadas aún.
 */
export const EMPTY_STYLE: StyleSpecification = {
  version: 8,
  name: 'Nortia · lienzo vacío',
  sources: {},
  layers: [
    {
      id: 'background',
      type: 'background',
      paint: {
        'background-color': '#101820',
      },
    },
  ],
}

export const INITIAL_VIEW = {
  center: [-110.3128, 24.1426] as [number, number],
  zoom: 11.5,
  city: 'La Paz, Baja California Sur',
}
