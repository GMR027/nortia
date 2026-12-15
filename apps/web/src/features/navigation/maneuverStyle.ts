import type { StyleSpecification } from 'maplibre-gl'
import mercedesJson from '../map/styles/mercedes2013.json'
import { offlineStyleFor } from '../offline/styles'

type LooseLayer = {
  id: string
  type: string
  maxzoom?: number
  paint?: Record<string, unknown>
  layout?: Record<string, unknown>
  [key: string]: unknown
}

type LooseStyle = {
  layers: LooseLayer[]
  [key: string]: unknown
}

const PALETTE = {
  background: '#e6e3db',
  wood: '#d4dfca',
  grass: '#dbe4d1',
  sand: '#e8e1cd',
  residential: '#d4d0c5',
  park: '#d2dfc8',
  water: '#9bc3d4',
  waterOutline: '#7faabc',
  waterway: '#9bc3d4',
  building: '#c8c3b7',
  buildingOutline: '#aba496',
  road: '#fcfbf8',
  roadCasing: '#8f897d',
} as const

const ROAD_FILL_WIDTHS: Record<string, unknown> = {
  'road-major': [
    'interpolate',
    ['exponential', 1.4],
    ['zoom'],
    13,
    8,
    16,
    17,
    18,
    28,
    20,
    36,
  ],
  'road-secondary': [
    'interpolate',
    ['exponential', 1.4],
    ['zoom'],
    13,
    5,
    16,
    13,
    18,
    22,
    20,
    28,
  ],
  'road-tertiary': [
    'interpolate',
    ['exponential', 1.4],
    ['zoom'],
    13,
    4,
    16,
    10,
    18,
    17,
    20,
    22,
  ],
  'road-minor': [
    'interpolate',
    ['exponential', 1.4],
    ['zoom'],
    13,
    2.5,
    16,
    8,
    18,
    13,
    20,
    17,
  ],
}

const ROAD_CASING_WIDTHS: Record<string, unknown> = {
  'road-major-casing': [
    'interpolate',
    ['exponential', 1.4],
    ['zoom'],
    13,
    12,
    16,
    23,
    18,
    36,
    20,
    46,
  ],
  'road-secondary-casing': [
    'interpolate',
    ['exponential', 1.4],
    ['zoom'],
    13,
    9,
    16,
    19,
    18,
    30,
    20,
    38,
  ],
  'road-tertiary-casing': [
    'interpolate',
    ['exponential', 1.4],
    ['zoom'],
    13,
    8,
    16,
    16,
    18,
    25,
    20,
    31,
  ],
  'road-minor-casing': [
    'interpolate',
    ['exponential', 1.4],
    ['zoom'],
    13,
    6,
    16,
    12,
    18,
    19,
    20,
    25,
  ],
}

const REMOVED_LAYER_IDS = new Set([
  'boundary',
  'topographic-hillshade',
  'route-glow',
  'route-casing',
  'route',
])
const REMOVED_LAYER_TYPES = new Set(['fill-extrusion', 'hillshade'])
const ROAD_LABEL_IDS = new Set([
  'road-label-major',
  'road-label-secondary',
  'road-label-tertiary',
  'road-label-minor',
])

function sourceStyle(online: boolean): StyleSpecification {
  const base = online
    ? (mercedesJson as unknown as StyleSpecification)
    : offlineStyleFor('mercedes')
  return JSON.parse(JSON.stringify(base)) as StyleSpecification
}

/**
 * Deriva del estilo Mercedes un mapa 2D limpio para la captura de maniobra:
 * sin etiquetas ni 3D, con bloques grises y vialidad blanca ensanchada.
 */
export function buildManeuverStyle(online: boolean): StyleSpecification {
  const style = sourceStyle(online) as unknown as LooseStyle
  const layers = style.layers.filter(
    (layer) =>
      !REMOVED_LAYER_IDS.has(layer.id) &&
      !REMOVED_LAYER_TYPES.has(layer.type) &&
      (layer.type !== 'symbol' || ROAD_LABEL_IDS.has(layer.id)),
  )

  for (const layer of layers) {
    layer.paint = { ...(layer.paint ?? {}) }
    layer.layout = { ...(layer.layout ?? {}) }

    switch (layer.id) {
      case 'background':
        layer.paint['background-color'] = PALETTE.background
        break
      case 'landcover-wood':
        layer.paint['fill-color'] = PALETTE.wood
        layer.paint['fill-opacity'] = 0.65
        break
      case 'landcover-grass':
        layer.paint['fill-color'] = PALETTE.grass
        layer.paint['fill-opacity'] = 0.65
        break
      case 'landcover-sand':
        layer.paint['fill-color'] = PALETTE.sand
        layer.paint['fill-opacity'] = 0.65
        break
      case 'residential':
        delete layer.maxzoom
        layer.paint['fill-color'] = PALETTE.residential
        layer.paint['fill-opacity'] = 0.96
        break
      case 'park':
        layer.paint['fill-color'] = PALETTE.park
        layer.paint['fill-opacity'] = 0.9
        break
      case 'water':
        layer.paint['fill-color'] = PALETTE.water
        break
      case 'water-outline':
        layer.paint['line-color'] = PALETTE.waterOutline
        break
      case 'waterway':
        layer.paint['line-color'] = PALETTE.waterway
        break
      case 'building':
        layer.paint['fill-color'] = PALETTE.building
        layer.paint['fill-opacity'] = 0.96
        layer.paint['fill-outline-color'] = PALETTE.buildingOutline
        break
      case 'building-outline':
        layer.paint['line-color'] = PALETTE.buildingOutline
        break
      case 'road-label-major':
      case 'road-label-secondary':
      case 'road-label-tertiary':
      case 'road-label-minor': {
        layer.layout['text-size'] =
          layer.id === 'road-label-major'
            ? [
                'interpolate',
                ['linear'],
                ['zoom'],
                13,
                13,
                16,
                16,
                18,
                18,
                20,
                20,
              ]
            : layer.id === 'road-label-secondary'
              ? [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  13,
                  11.5,
                  16,
                  14.5,
                  18,
                  16.5,
                  20,
                  18,
                ]
              : layer.id === 'road-label-tertiary'
                ? [
                    'interpolate',
                    ['linear'],
                    ['zoom'],
                    13,
                    10.5,
                    16,
                    13.5,
                    18,
                    15.5,
                    20,
                    17,
                  ]
                : [
                    'interpolate',
                    ['linear'],
                    ['zoom'],
                    13.5,
                    10,
                    16,
                    12.5,
                    18,
                    14.5,
                    20,
                    16,
                  ]
        layer.layout['text-padding'] = 2
        layer.layout['text-letter-spacing'] = 0.01
        layer.paint['text-color'] =
          layer.id === 'road-label-major'
            ? '#3f3d38'
            : layer.id === 'road-label-secondary'
              ? '#4d4a44'
              : '#5a574f'
        layer.paint['text-halo-color'] = '#ffffff'
        layer.paint['text-halo-width'] = 2.2
        break
      }
      default:
        if (layer.id in ROAD_FILL_WIDTHS) {
          layer.paint['line-color'] = PALETTE.road
          layer.paint['line-width'] = ROAD_FILL_WIDTHS[layer.id]
          layer.paint['line-opacity'] = 1
          layer.layout['line-cap'] = 'round'
          layer.layout['line-join'] = 'round'
        } else if (layer.id in ROAD_CASING_WIDTHS) {
          layer.paint['line-color'] = PALETTE.roadCasing
          layer.paint['line-width'] = ROAD_CASING_WIDTHS[layer.id]
          layer.paint['line-opacity'] = 1
          layer.layout['line-cap'] = 'round'
          layer.layout['line-join'] = 'round'
        }
    }
  }

  style.layers = layers
  return style as unknown as StyleSpecification
}
