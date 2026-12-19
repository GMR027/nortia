import type {
  AddLayerObject,
  LightSpecification,
  Map as MapLibreMap,
  SkySpecification,
} from 'maplibre-gl'
import type { MapStyleName } from './MapPreferencesContext'
import {
  effectiveProfileColor,
  mapColorProfileKey,
  normalizeHexColor,
  type MapColorProfile,
} from './mapStyleProfiles'

const ROOF_LAYER_ID = 'building-3d-roof'
const ROOF_THICKNESS_METERS = 0.9
const ROOF_LIFT_METERS = 0.15

type RoadPalette = {
  major: string
  majorCasing: string
  secondary: string
  secondaryCasing: string
  tertiary: string
  tertiaryCasing: string
  minor: string
  minorCasing: string
}

type StyleVisuals = {
  buildingWall: string
  buildingRoof: string
  buildingFlat: string
  buildingFlatOpacity: number
  buildingOutline: string
  buildingHeightScale: number
  background: string
  water: string
  roads: RoadPalette
  sky: SkySpecification
  skyImmersive: SkySpecification
  light: LightSpecification
  lightImmersive: LightSpecification
}

/**
 * Paleta inmersiva: más contraste entre suelo, vías y edificios, techos
 * diferenciados y una atmósfera con horizonte marcado. Los valores base
 * (sky y light) coinciden con los estilos JSON para poder apagar el modo.
 */
const VISUALS: Record<MapStyleName, StyleVisuals> = {
  mercedes: {
    buildingWall: '#cfc7b8',
    buildingRoof: '#efe9dc',
    buildingFlat: '#d2cbbb',
    buildingFlatOpacity: 0.9,
    buildingOutline: '#a79f8f',
    buildingHeightScale: 1.5,
    background: '#eceae3',
    water: '#93c0d1',
    roads: {
      major: '#f2c200',
      majorCasing: '#b88900',
      secondary: '#dcc796',
      secondaryCasing: '#a99462',
      tertiary: '#cfcfcc',
      tertiaryCasing: '#9c9c99',
      minor: '#d6d6d3',
      minorCasing: '#a6a6a3',
    },
    sky: {
      'sky-color': '#d7e7f2',
      'horizon-color': '#f3efe4',
      'fog-color': '#e8e6df',
      'fog-ground-blend': 0.5,
      'horizon-fog-blend': 0.8,
      'sky-horizon-blend': 0.7,
      'atmosphere-blend': 0.5,
    },
    skyImmersive: {
      'sky-color': '#8fb9d6',
      'horizon-color': '#f7ead0',
      'fog-color': '#e6dfd0',
      'fog-ground-blend': 0.7,
      'horizon-fog-blend': 0.92,
      'sky-horizon-blend': 0.85,
      'atmosphere-blend': 0.95,
    },
    light: {
      anchor: 'viewport',
      color: '#ffffff',
      intensity: 0.45,
      position: [1.2, 210, 30],
    },
    lightImmersive: {
      anchor: 'viewport',
      color: '#fff6e2',
      intensity: 0.7,
      position: [1.2, 205, 48],
    },
  },
  dark: {
    buildingWall: '#243a55',
    buildingRoof: '#3f5f82',
    buildingFlat: '#1b2c40',
    buildingFlatOpacity: 0.9,
    buildingOutline: '#3d5876',
    buildingHeightScale: 1.6,
    background: '#07182b',
    water: '#0b3553',
    roads: {
      major: '#f2c200',
      majorCasing: '#7d6200',
      secondary: '#b9a77f',
      secondaryCasing: '#5f5235',
      tertiary: '#5f7488',
      tertiaryCasing: '#2f4052',
      minor: '#4a5d70',
      minorCasing: '#27384a',
    },
    sky: {
      'sky-color': '#020b16',
      'horizon-color': '#0b2238',
      'fog-color': '#051425',
      'fog-ground-blend': 0.6,
      'horizon-fog-blend': 0.85,
      'sky-horizon-blend': 0.8,
      'atmosphere-blend': 0.6,
    },
    skyImmersive: {
      'sky-color': '#061427',
      'horizon-color': '#2f5678',
      'fog-color': '#0b2238',
      'fog-ground-blend': 0.78,
      'horizon-fog-blend': 0.95,
      'sky-horizon-blend': 0.9,
      'atmosphere-blend': 1,
    },
    light: {
      anchor: 'viewport',
      color: '#bcd7ff',
      intensity: 0.3,
      position: [1.2, 210, 30],
    },
    lightImmersive: {
      anchor: 'viewport',
      color: '#e4eeff',
      intensity: 0.7,
      position: [1.15, 205, 50],
    },
  },
  satellite: {
    buildingWall: '#bdb5a6',
    buildingRoof: '#ddd6c8',
    buildingFlat: '#c6beb0',
    buildingFlatOpacity: 0.9,
    buildingOutline: '#a79f90',
    buildingHeightScale: 1.5,
    background: '#051425',
    water: '#0b3553',
    roads: {
      major: '#f2c200',
      majorCasing: '#7d6200',
      secondary: '#b9a77f',
      secondaryCasing: '#5f5235',
      tertiary: '#5f7488',
      tertiaryCasing: '#2f4052',
      minor: '#4a5d70',
      minorCasing: '#27384a',
    },
    sky: {
      'sky-color': '#8fb6cc',
      'horizon-color': '#dfe8ee',
      'fog-color': '#dce6ea',
      'fog-ground-blend': 0.5,
      'horizon-fog-blend': 0.8,
      'sky-horizon-blend': 0.7,
      'atmosphere-blend': 0.4,
    },
    skyImmersive: {
      'sky-color': '#6f9fbd',
      'horizon-color': '#ead9b8',
      'fog-color': '#cfdbe2',
      'fog-ground-blend': 0.68,
      'horizon-fog-blend': 0.92,
      'sky-horizon-blend': 0.85,
      'atmosphere-blend': 0.9,
    },
    light: {
      anchor: 'viewport',
      color: '#ffffff',
      intensity: 0.25,
      position: [1.2, 210, 30],
    },
    lightImmersive: {
      anchor: 'viewport',
      color: '#f4f8ff',
      intensity: 0.55,
      position: [1.2, 205, 45],
    },
  },
}

function mixHex(color: string, target: string, amount: number): string {
  const source = normalizeHexColor(color)
  const dest = normalizeHexColor(target)
  if (!source || !dest) return color
  const channel = (hex: string, offset: number) =>
    parseInt(hex.slice(offset, offset + 2), 16)
  const mix = (offset: number) =>
    Math.round(
      channel(source, offset) +
        (channel(dest, offset) - channel(source, offset)) * amount,
    )
      .toString(16)
      .padStart(2, '0')
  return `#${mix(1)}${mix(3)}${mix(5)}`.toUpperCase()
}

function visualsFor(
  styleName: MapStyleName,
  profile: MapColorProfile | null,
): StyleVisuals {
  const base = VISUALS[styleName]
  if (!profile) return base
  const color = (token: string) => effectiveProfileColor(profile, token)
  const building = color('building')
  return {
    ...base,
    buildingWall: building,
    buildingRoof: mixHex(building, '#ffffff', 0.18),
    buildingFlat: building,
    buildingOutline: color('buildingOutline'),
    background: color('background'),
    water: color('water'),
    roads: {
      major: color('roadMajor'),
      majorCasing: color('roadMajorCasing'),
      secondary: color('roadSecondary'),
      secondaryCasing: color('roadSecondaryCasing'),
      tertiary: color('roadTertiary'),
      tertiaryCasing: color('roadTertiaryCasing'),
      minor: color('roadMinor'),
      minorCasing: color('roadMinorCasing'),
    },
  }
}

/** Guarda los valores originales para poder apagar el modo sin recargar. */
const originals = new WeakMap<MapLibreMap, Map<string, unknown>>()

function getLayerPaint(
  map: MapLibreMap,
  layerId: string,
  property: string,
): unknown {
  return map.getPaintProperty(layerId, property as never)
}

function setLayerPaint(
  map: MapLibreMap,
  layerId: string,
  property: string,
  value: unknown,
) {
  map.setPaintProperty(layerId, property as never, value as never)
}

function remember(
  map: MapLibreMap,
  styleName: string,
  layerId: string,
  property: string,
): unknown {
  let store = originals.get(map)
  if (!store) {
    store = new Map()
    originals.set(map, store)
  }
  const key = `${styleName}:${layerId}:${property}`
  if (!store.has(key)) {
    store.set(key, getLayerPaint(map, layerId, property))
  }
  return store.get(key)
}

function setPaint(
  map: MapLibreMap,
  styleName: string,
  layerId: string,
  property: string,
  value: unknown,
) {
  if (!map.getLayer(layerId)) return
  remember(map, styleName, layerId, property)
  setLayerPaint(map, layerId, property, value)
}

function restorePaint(
  map: MapLibreMap,
  styleName: string,
  layerId: string,
  property: string,
) {
  if (!map.getLayer(layerId)) return
  const store = originals.get(map)
  const key = `${styleName}:${layerId}:${property}`
  const value = store?.get(key)
  if (value === undefined) return
  setLayerPaint(map, layerId, property, value)
}

function restoreAllPaint(map: MapLibreMap, styleName: string) {
  const layers: Array<[string, string]> = [
    ['background', 'background-color'],
    ['water', 'fill-color'],
    ['building', 'fill-color'],
    ['building', 'fill-opacity'],
    ['building', 'fill-outline-color'],
    ['building-outline', 'line-color'],
    ['building-3d', 'fill-extrusion-color'],
    ['building-3d', 'fill-extrusion-height'],
    ['building-3d', 'fill-extrusion-base'],
    ['building-3d', 'fill-extrusion-opacity'],
    ['building-3d', 'fill-extrusion-vertical-gradient'],
    ['road-major', 'line-color'],
    ['road-major-casing', 'line-color'],
    ['road-secondary', 'line-color'],
    ['road-secondary-casing', 'line-color'],
    ['road-tertiary', 'line-color'],
    ['road-tertiary-casing', 'line-color'],
    ['road-minor', 'line-color'],
    ['road-minor-casing', 'line-color'],
  ]

  for (const [layerId, property] of layers) {
    restorePaint(map, styleName, layerId, property)
  }
}

function scaledHeight(scale: number): unknown {
  return ['*', ['coalesce', ['get', 'render_height'], 6], scale]
}

function ensureRoofLayer(
  map: MapLibreMap,
  visuals: StyleVisuals,
  enabled: boolean,
) {
  if (!enabled) {
    if (map.getLayer(ROOF_LAYER_ID)) {
      try {
        map.removeLayer(ROOF_LAYER_ID)
      } catch {
        // El estilo puede haberse reconstruido.
      }
    }
    return
  }

  if (!map.getLayer('building-3d')) return

  const height = scaledHeight(visuals.buildingHeightScale)
  const roofPaint = {
    'fill-extrusion-color': visuals.buildingRoof,
    'fill-extrusion-height': ['+', height, ROOF_LIFT_METERS],
    'fill-extrusion-base': [
      'max',
      0,
      ['-', height, ROOF_THICKNESS_METERS],
    ],
    'fill-extrusion-opacity': 0.98,
    'fill-extrusion-vertical-gradient': false,
  }

  if (map.getLayer(ROOF_LAYER_ID)) {
    for (const [property, value] of Object.entries(roofPaint)) {
      setLayerPaint(map, ROOF_LAYER_ID, property, value)
    }
    return
  }

  const layers = map.getStyle().layers ?? []
  const index = layers.findIndex((layer) => layer.id === 'building-3d')
  const beforeId = index >= 0 ? layers[index + 1]?.id : undefined

  const roof = {
    id: ROOF_LAYER_ID,
    type: 'fill-extrusion',
    source: 'openmaptiles',
    'source-layer': 'building',
    minzoom: 13,
    paint: roofPaint,
  } as unknown as AddLayerObject
  map.addLayer(roof, beforeId)
}

/**
 * Da volumen, contraste y atmósfera cuando el modo inmersivo está activo.
 * Si se apaga, devuelve los valores originales del estilo.
 */
export function applyImmersive3DStyle(
  map: MapLibreMap,
  styleName: MapStyleName,
  enabled: boolean,
  profile: MapColorProfile | null = null,
): void {
  const visuals = visualsFor(styleName, profile)
  const styleContext = `${styleName}:${mapColorProfileKey(profile)}`

  try {
    if (enabled) {
      setPaint(map, styleContext, 'background', 'background-color', visuals.background)
      setPaint(map, styleContext, 'water', 'fill-color', visuals.water)
      setPaint(map, styleContext, 'building', 'fill-color', visuals.buildingFlat)
      setPaint(map, styleContext, 'building', 'fill-opacity', visuals.buildingFlatOpacity)
      setPaint(map, styleContext, 'building', 'fill-outline-color', visuals.buildingOutline)
      setPaint(map, styleContext, 'building-outline', 'line-color', visuals.buildingOutline)

      if (map.getLayer('building-3d')) {
        setPaint(
          map,
          styleContext,
          'building-3d',
          'fill-extrusion-color',
          visuals.buildingWall,
        )
        setPaint(
          map,
          styleContext,
          'building-3d',
          'fill-extrusion-height',
          scaledHeight(visuals.buildingHeightScale),
        )
        setPaint(map, styleContext, 'building-3d', 'fill-extrusion-opacity', 0.97)
        setPaint(
          map,
          styleContext,
          'building-3d',
          'fill-extrusion-vertical-gradient',
          true,
        )
      }

      setPaint(map, styleContext, 'road-major', 'line-color', visuals.roads.major)
      setPaint(map, styleContext, 'road-major-casing', 'line-color', visuals.roads.majorCasing)
      setPaint(map, styleContext, 'road-secondary', 'line-color', visuals.roads.secondary)
      setPaint(map, styleContext, 'road-secondary-casing', 'line-color', visuals.roads.secondaryCasing)
      setPaint(map, styleContext, 'road-tertiary', 'line-color', visuals.roads.tertiary)
      setPaint(map, styleContext, 'road-tertiary-casing', 'line-color', visuals.roads.tertiaryCasing)
      setPaint(map, styleContext, 'road-minor', 'line-color', visuals.roads.minor)
      setPaint(map, styleContext, 'road-minor-casing', 'line-color', visuals.roads.minorCasing)

      ensureRoofLayer(map, visuals, true)
    } else {
      restoreAllPaint(map, styleContext)
      ensureRoofLayer(map, visuals, false)
    }
  } catch {
    // El estilo puede estar cargando; se reintenta en style.load.
  }

  try {
    map.setSky(enabled ? visuals.skyImmersive : visuals.sky)
  } catch {
    // El cielo puede no existir en estilos antiguos.
  }

  try {
    map.setLight(enabled ? visuals.lightImmersive : visuals.light)
  } catch {
    // La luz puede tardar en estar lista.
  }
}
