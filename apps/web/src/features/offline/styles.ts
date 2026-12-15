import type { StyleSpecification } from 'maplibre-gl'
import mercedesJson from '../map/styles/mercedes2013.json'
import darkJson from '../map/styles/dark.json'
import satelliteJson from '../map/styles/satellite.json'
import type { MapStyleName } from '../map/MapPreferencesContext'
import {
  DEFAULT_DEM_TEMPLATE,
  DEFAULT_GLYPHS_TEMPLATE,
  DEFAULT_SATELLITE_TEMPLATE,
  DEM_MAX_ZOOM,
  SATELLITE_MAX_ZOOM,
  VECTOR_MAX_ZOOM,
} from './constants'

export const BASE_STYLES: Record<MapStyleName, StyleSpecification> = {
  mercedes: mercedesJson as unknown as StyleSpecification,
  dark: darkJson as unknown as StyleSpecification,
  satellite: satelliteJson as unknown as StyleSpecification,
}

const offlineCache = new Map<MapStyleName, StyleSpecification>()

type AnySource = Record<string, unknown> & {
  type?: string
  tiles?: string[]
  attribution?: string
  tileSize?: number
  encoding?: string
  minzoom?: number
  maxzoom?: number
}

/**
 * Convierte un estilo normal en uno que lee de nuestro protocolo `nortia://`.
 * Mantiene colores, capas, etiquetas y atribución; solo cambian las fuentes.
 */
export function offlineStyleFor(name: MapStyleName): StyleSpecification {
  const cached = offlineCache.get(name)
  if (cached) return cached

  const style = JSON.parse(
    JSON.stringify(BASE_STYLES[name]),
  ) as StyleSpecification
  const sources = style.sources as Record<string, AnySource>
  const openmaptiles = sources.openmaptiles ?? {}

  const nextSources: Record<string, AnySource> = {
    ...sources,
    openmaptiles: {
      type: 'vector',
      tiles: ['nortia://vector/{z}/{x}/{y}'],
      minzoom: 0,
      maxzoom: VECTOR_MAX_ZOOM,
      ...(openmaptiles.attribution
        ? { attribution: openmaptiles.attribution }
        : {}),
    },
  }

  if (sources.terrain) {
    nextSources.terrain = {
      type: 'raster-dem',
      tiles: ['nortia://dem/{z}/{x}/{y}'],
      tileSize: sources.terrain.tileSize ?? 256,
      maxzoom: DEM_MAX_ZOOM,
      encoding: sources.terrain.encoding ?? 'terrarium',
      ...(sources.terrain.attribution
        ? { attribution: sources.terrain.attribution }
        : {}),
    }
  }

  if (sources.satellite) {
    nextSources.satellite = {
      type: 'raster',
      tiles: ['nortia://satellite/{z}/{x}/{y}'],
      tileSize: sources.satellite.tileSize ?? 256,
      maxzoom: SATELLITE_MAX_ZOOM,
      ...(sources.satellite.attribution
        ? { attribution: sources.satellite.attribution }
        : {}),
    }
  }

  style.sources = nextSources as StyleSpecification['sources']
  style.glyphs = 'nortia://glyph/{fontstack}/{range}.pbf'

  offlineCache.set(name, style)
  return style
}

export function fontstacks(): string[] {
  const stacks = new Set<string>()

  for (const style of Object.values(BASE_STYLES)) {
    for (const layer of style.layers) {
      if (layer.type !== 'symbol') continue
      const fonts = (layer.layout as { 'text-font'?: unknown } | undefined)?.[
        'text-font'
      ]
      if (Array.isArray(fonts) && fonts.every((font) => typeof font === 'string')) {
        stacks.add(fonts.join(','))
      }
    }
  }

  return [...stacks]
}

export function glyphTemplate(): string {
  return BASE_STYLES.mercedes.glyphs ?? DEFAULT_GLYPHS_TEMPLATE
}

export function satelliteTemplate(): string {
  const source = BASE_STYLES.satellite.sources.satellite as AnySource | undefined
  return source?.tiles?.[0] ?? DEFAULT_SATELLITE_TEMPLATE
}

export function demTemplate(): string {
  // Las descargas offline guardan el PNG original de AWS; el protocolo
  // `nortia://` lo sanea al servirlo al mapa.
  return DEFAULT_DEM_TEMPLATE
}
