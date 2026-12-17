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
  background: '#edf0ed',
  wood: '#cbdcc9',
  grass: '#dbe7d7',
  sand: '#e9e1d1',
  residential: '#e8e8e1',
  park: '#c6dfca',
  water: '#99c9d9',
  waterOutline: '#75adbf',
  waterway: '#8fc0d0',
  building: '#c3ced0',
  buildingOutline: '#899ba0',
  buildingShadow: '#697981',
  road: '#fffefa',
  roadCasing: '#89969b',
  roadCasingSecondary: '#a1aaa9',
  roadCasingLocal: '#b2b9b6',
  roadCasingMinor: '#c2c7c2',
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
    25,
    20,
    31,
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
    20,
    20,
    24,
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
    15,
    20,
    19,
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
    12,
    20,
    15,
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
    32,
    20,
    40,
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
    26,
    20,
    33,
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
    22,
    20,
    28,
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
    17,
    20,
    22,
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

  const buildingIndex = layers.findIndex((layer) => layer.id === 'building')
  if (buildingIndex >= 0) {
    const building = layers[buildingIndex]
    if (building) {
      const shadow = JSON.parse(JSON.stringify(building)) as LooseLayer
      shadow.id = 'maneuver-building-shadow'
      shadow.paint = {
        ...(shadow.paint ?? {}),
        'fill-color': PALETTE.buildingShadow,
        'fill-opacity': 0.26,
        'fill-outline-color': PALETTE.buildingShadow,
        'fill-translate': [1.8, 3],
        'fill-translate-anchor': 'viewport',
      }
      layers.splice(buildingIndex, 0, shadow)
    }
  }

  const roadShadows: LooseLayer[] = []
  for (const layer of layers) {
    if (!layer.id.endsWith('-casing')) continue
    const shadow = JSON.parse(JSON.stringify(layer)) as LooseLayer
    shadow.id = `maneuver-${layer.id}-shadow`
    shadow.paint = {
      ...(shadow.paint ?? {}),
      'line-color': '#65747b',
      'line-opacity': 0.23,
      'line-blur': 2,
      'line-translate': [0.8, 2.4],
      'line-translate-anchor': 'viewport',
    }
    roadShadows.push(shadow)
  }
  for (const shadow of roadShadows) {
    const originalId = shadow.id.replace('maneuver-', '').replace('-shadow', '')
    const index = layers.findIndex((layer) => layer.id === originalId)
    if (index >= 0) layers.splice(index, 0, shadow)
  }

  const majorRoadIndex = layers.findIndex((layer) => layer.id === 'road-major')
  const majorRoad = layers[majorRoadIndex]
  if (majorRoadIndex >= 0 && majorRoad) {
    const laneGuide = JSON.parse(JSON.stringify(majorRoad)) as LooseLayer
    laneGuide.id = 'maneuver-road-major-lane-guide'
    laneGuide.paint = {
      ...(laneGuide.paint ?? {}),
      'line-color': '#d8d6cf',
      'line-width': [
        'interpolate',
        ['linear'],
        ['zoom'],
        14,
        0.45,
        18,
        0.9,
      ],
      'line-opacity': 0.84,
      'line-dasharray': [2.4, 4.8],
      'line-blur': 0,
    }
    layers.splice(majorRoadIndex + 1, 0, laneGuide)
  }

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
        layer.paint['fill-color'] = [
          'interpolate',
          ['linear'],
          ['to-number', ['coalesce', ['get', 'render_height'], 6]],
          0,
          '#d4dcda',
          6,
          '#c7d1d1',
          16,
          '#bac8ca',
          40,
          '#aebfc2',
        ]
        layer.paint['fill-opacity'] = 0.94
        layer.paint['fill-outline-color'] = PALETTE.buildingOutline
        break
      case 'building-outline':
        layer.paint['line-color'] = '#8f9ea3'
        layer.paint['line-width'] = [
          'interpolate',
          ['linear'],
          ['zoom'],
          14,
          0.35,
          18,
          0.85,
        ]
        layer.paint['line-opacity'] = 0.72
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
          layer.paint['line-color'] =
            layer.id === 'road-major-casing'
              ? PALETTE.roadCasing
              : layer.id === 'road-secondary-casing'
                ? PALETTE.roadCasingSecondary
                : layer.id === 'road-tertiary-casing'
                  ? PALETTE.roadCasingLocal
                  : PALETTE.roadCasingMinor
          layer.paint['line-width'] = ROAD_CASING_WIDTHS[layer.id]
          layer.paint['line-opacity'] = 0.96
          layer.layout['line-cap'] = 'round'
          layer.layout['line-join'] = 'round'
        }
    }
  }

  style.layers = layers
  return style as unknown as StyleSpecification
}
