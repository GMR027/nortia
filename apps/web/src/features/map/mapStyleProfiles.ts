import type { StyleSpecification } from 'maplibre-gl'

export const MAP_COLOR_PROFILE_SCHEMA_VERSION = 1
export const MAP_COLOR_PROFILES_MAX = 20

export const MAP_COLOR_PROFILE_BASES = ['mercedes', 'dark'] as const
export type MapColorProfileBase = (typeof MAP_COLOR_PROFILE_BASES)[number]

export type MapColorProfile = {
  version: number
  id: string
  name: string
  baseStyle: MapColorProfileBase
  tokens: Record<string, string>
  createdAt?: string
  updatedAt?: string
}

export type MapColorTokenDefinition = {
  id: string
  labelKey: string
  label: string
  defaults: Record<MapColorProfileBase, string>
}

export type MapColorTokenGroup = {
  titleKey: string
  title: string
  tokens: MapColorTokenDefinition[]
}

export const MAP_COLOR_GROUPS: MapColorTokenGroup[] = [
  {
    titleKey: 'mapColorGroupTerrain',
    title: 'Terreno',
    tokens: [
      { id: 'background', labelKey: 'mapColorTokenBackground', label: 'Fondo', defaults: { mercedes: '#E8E6DF', dark: '#051425' } },
      { id: 'residential', labelKey: 'mapColorTokenResidential', label: 'Zonas residenciales', defaults: { mercedes: '#EFEDE6', dark: '#0E1C2D' } },
      { id: 'wood', labelKey: 'mapColorTokenWood', label: 'Bosque', defaults: { mercedes: '#D8E3D0', dark: '#0B2424' } },
      { id: 'grass', labelKey: 'mapColorTokenGrass', label: 'Pasto', defaults: { mercedes: '#E0E8D6', dark: '#0D2A2A' } },
      { id: 'sand', labelKey: 'mapColorTokenSand', label: 'Arena', defaults: { mercedes: '#EEE7D1', dark: '#1F2623' } },
      { id: 'park', labelKey: 'mapColorTokenPark', label: 'Parques', defaults: { mercedes: '#DCE7CF', dark: '#0D2A2A' } },
    ],
  },
  {
    titleKey: 'mapColorGroupWater',
    title: 'Agua',
    tokens: [
      { id: 'water', labelKey: 'mapColorTokenWater', label: 'Agua', defaults: { mercedes: '#9FC4D4', dark: '#07243A' } },
      { id: 'waterOutline', labelKey: 'mapColorTokenWaterOutline', label: 'Contorno de agua', defaults: { mercedes: '#7FA9BC', dark: '#1F5A75' } },
      { id: 'waterway', labelKey: 'mapColorTokenWaterway', label: 'Ríos', defaults: { mercedes: '#9FC4D4', dark: '#07243A' } },
    ],
  },
  {
    titleKey: 'mapColorGroupBuildings',
    title: 'Edificios y límites',
    tokens: [
      { id: 'building', labelKey: 'mapColorTokenBuilding', label: 'Edificios', defaults: { mercedes: '#D8D3C7', dark: '#16222E' } },
      { id: 'buildingOutline', labelKey: 'mapColorTokenBuildingOutline', label: 'Contorno de edificios', defaults: { mercedes: '#B8B2A5', dark: '#2C3A4C' } },
      { id: 'boundary', labelKey: 'mapColorTokenBoundary', label: 'Límites administrativos', defaults: { mercedes: '#B8B1A3', dark: '#2C3A4C' } },
    ],
  },
  {
    titleKey: 'mapColorGroupRoads',
    title: 'Vías',
    tokens: [
      { id: 'roadMajor', labelKey: 'mapColorTokenRoadMajor', label: 'Vías principales', defaults: { mercedes: '#F2C200', dark: '#F2C200' } },
      { id: 'roadMajorCasing', labelKey: 'mapColorTokenRoadMajorCasing', label: 'Contorno principal', defaults: { mercedes: '#B88900', dark: '#07111C' } },
      { id: 'roadSecondary', labelKey: 'mapColorTokenRoadSecondary', label: 'Vías secundarias', defaults: { mercedes: '#D9C393', dark: '#9C8C68' } },
      { id: 'roadSecondaryCasing', labelKey: 'mapColorTokenRoadSecondaryCasing', label: 'Contorno secundario', defaults: { mercedes: '#A99462', dark: '#07111C' } },
      { id: 'roadTertiary', labelKey: 'mapColorTokenRoadTertiary', label: 'Vías terciarias', defaults: { mercedes: '#CFCFCD', dark: '#4B5C6D' } },
      { id: 'roadTertiaryCasing', labelKey: 'mapColorTokenRoadTertiaryCasing', label: 'Contorno terciario', defaults: { mercedes: '#A3A3A1', dark: '#07111C' } },
      { id: 'roadMinor', labelKey: 'mapColorTokenRoadMinor', label: 'Calles menores', defaults: { mercedes: '#DCDCDC', dark: '#3B4A59' } },
      { id: 'roadMinorCasing', labelKey: 'mapColorTokenRoadMinorCasing', label: 'Contorno de calles', defaults: { mercedes: '#A6A6A6', dark: '#07111C' } },
    ],
  },
  {
    titleKey: 'mapColorGroupLabels',
    title: 'Etiquetas y relieve',
    tokens: [
      { id: 'labelWater', labelKey: 'mapColorTokenLabelWater', label: 'Etiquetas de agua', defaults: { mercedes: '#4C6F82', dark: '#7FB8D4' } },
      { id: 'labelRoad', labelKey: 'mapColorTokenLabelRoad', label: 'Etiquetas de calles', defaults: { mercedes: '#4B4B4B', dark: '#C7D1DA' } },
      { id: 'labelPlace', labelKey: 'mapColorTokenLabelPlace', label: 'Etiquetas de lugares', defaults: { mercedes: '#2E2E2E', dark: '#E8E6DF' } },
      { id: 'labelHalo', labelKey: 'mapColorTokenLabelHalo', label: 'Halo de etiquetas', defaults: { mercedes: '#FFFFFF', dark: '#051425' } },
      { id: 'hillshadeShadow', labelKey: 'mapColorTokenHillshadeShadow', label: 'Relieve: sombras', defaults: { mercedes: '#000000', dark: '#000000' } },
      { id: 'hillshadeHighlight', labelKey: 'mapColorTokenHillshadeHighlight', label: 'Relieve: luces', defaults: { mercedes: '#FFFFFF', dark: '#FFFFFF' } },
      { id: 'hillshadeAccent', labelKey: 'mapColorTokenHillshadeAccent', label: 'Relieve: acento', defaults: { mercedes: '#000000', dark: '#000000' } },
    ],
  },
  {
    titleKey: 'mapColorGroupMarkers',
    title: 'Marcadores',
    tokens: [
      { id: 'markerBackground', labelKey: 'mapColorTokenMarkerBackground', label: 'Fondo del marcador', defaults: { mercedes: '#0B1A2B', dark: '#0B1A2B' } },
      { id: 'markerBorder', labelKey: 'mapColorTokenMarkerBorder', label: 'Borde del marcador', defaults: { mercedes: '#F2C200', dark: '#F2C200' } },
      { id: 'markerIcon', labelKey: 'mapColorTokenMarkerIcon', label: 'Icono del marcador', defaults: { mercedes: '#F2C200', dark: '#F2C200' } },
    ],
  },
  {
    titleKey: 'mapColorGroupRoute',
    title: 'Ruta',
    tokens: [
      { id: 'route', labelKey: 'mapColorTokenRoute', label: 'Color de ruta (opcional)', defaults: { mercedes: '', dark: '' } },
    ],
  },
]

export const MAP_COLOR_TOKENS: MapColorTokenDefinition[] = MAP_COLOR_GROUPS.flatMap(
  (group) => group.tokens,
)

const TOKEN_BY_ID = new Map(MAP_COLOR_TOKENS.map((token) => [token.id, token]))
export const ROUTE_TOKEN_ID = 'route'

export function normalizeMapColorProfileBase(value: unknown): MapColorProfileBase {
  return value === 'dark' ? 'dark' : 'mercedes'
}

export function normalizeHexColor(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const raw = value.trim()
  if (!raw) return null
  const body = raw.startsWith('#') ? raw.slice(1) : raw
  let expanded: string
  if (body.length === 3) {
    expanded = body
      .split('')
      .map((part) => part + part)
      .join('')
  } else if (body.length === 6) {
    expanded = body
  } else {
    return null
  }
  if (!/^[0-9a-fA-F]{6}$/.test(expanded)) return null
  return `#${expanded.toUpperCase()}`
}

export function defaultColorFor(
  base: MapColorProfileBase,
  tokenId: string,
): string {
  return TOKEN_BY_ID.get(tokenId)?.defaults[base] ?? ''
}

export function effectiveProfileColor(
  profile: Pick<MapColorProfile, 'baseStyle' | 'tokens'>,
  tokenId: string,
): string {
  const override = normalizeHexColor(profile.tokens[tokenId])
  if (override) return override
  return defaultColorFor(normalizeMapColorProfileBase(profile.baseStyle), tokenId)
}

export function routeColorForProfile(profile: MapColorProfile | null): string | null {
  if (!profile) return null
  return normalizeHexColor(profile.tokens[ROUTE_TOKEN_ID])
}

export type PoiMarkerColors = {
  background: string
  border: string
  icon: string
}

export function poiMarkerColorsFor(
  profile: MapColorProfile | null,
): PoiMarkerColors {
  if (!profile) {
    return { background: '#0B1A2B', border: '#F2C200', icon: '#F2C200' }
  }
  return {
    background: effectiveProfileColor(profile, 'markerBackground') || '#0B1A2B',
    border: effectiveProfileColor(profile, 'markerBorder') || '#F2C200',
    icon: effectiveProfileColor(profile, 'markerIcon') || '#F2C200',
  }
}

export function isProfileDark(profile: MapColorProfile | null): boolean {
  if (!profile) return false
  if (profile.baseStyle === 'dark') return true
  const background = effectiveProfileColor(profile, 'background')
  const hex = normalizeHexColor(background)
  if (!hex) return false
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  return (r * 0.299 + g * 0.587 + b * 0.114) < 128
}

export function normalizeMapColorProfile(input: unknown): MapColorProfile | null {
  if (!input || typeof input !== 'object') return null
  const raw = input as Record<string, unknown>
  const id = typeof raw.id === 'string' ? raw.id.trim() : ''
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 60) : ''
  if (!id || !name) return null
  const baseStyle = normalizeMapColorProfileBase(raw.baseStyle)
  const tokens: Record<string, string> = {}
  const rawTokens =
    raw.tokens && typeof raw.tokens === 'object'
      ? (raw.tokens as Record<string, unknown>)
      : {}
  for (const token of MAP_COLOR_TOKENS) {
    const value = normalizeHexColor(rawTokens[token.id])
    if (!value) continue
    if (token.id === ROUTE_TOKEN_ID) {
      tokens[token.id] = value
      continue
    }
    const fallback = defaultColorFor(baseStyle, token.id)
    if (fallback && value === fallback) continue
    tokens[token.id] = value
  }
  const now = new Date().toISOString()
  return {
    version: MAP_COLOR_PROFILE_SCHEMA_VERSION,
    id,
    name,
    baseStyle,
    tokens,
    createdAt:
      typeof raw.createdAt === 'string' && raw.createdAt
        ? raw.createdAt
        : now,
    updatedAt:
      typeof raw.updatedAt === 'string' && raw.updatedAt
        ? raw.updatedAt
        : now,
  }
}

export function normalizeMapColorProfileList(input: unknown): MapColorProfile[] {
  if (!Array.isArray(input)) return []
  const seen = new Set<string>()
  const result: MapColorProfile[] = []
  for (const item of input) {
    const profile = normalizeMapColorProfile(item)
    if (!profile || seen.has(profile.id)) continue
    seen.add(profile.id)
    result.push(profile)
    if (result.length >= MAP_COLOR_PROFILES_MAX) break
  }
  return result
}

export function createEmptyMapColorProfile(
  name: string,
  baseStyle: MapColorProfileBase = 'mercedes',
  id?: string,
): MapColorProfile {
  const now = new Date().toISOString()
  return {
    version: MAP_COLOR_PROFILE_SCHEMA_VERSION,
    id:
      id ??
      (typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `profile-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`),
    name: name.trim().slice(60),
    baseStyle: normalizeMapColorProfileBase(baseStyle),
    tokens: {},
    createdAt: now,
    updatedAt: now,
  }
}

export function mapColorProfileKey(profile: MapColorProfile | null): string {
  if (!profile) return 'none'
  const tokens = Object.keys(profile.tokens)
    .sort()
    .map((key) => `${key}=${profile.tokens[key]}`)
    .join(',')
  return `${profile.id}:${profile.baseStyle}:${tokens}`
}

type MutableLayer = {
  id: string
  paint?: Record<string, unknown>
  [key: string]: unknown
}

/**
 * Devuelve una copia del estilo base con los tokens del perfil aplicados.
 * Los tokens ausentes dejan intactas las propiedades originales del estilo.
 */
export function applyMapColorProfile(
  base: StyleSpecification,
  profile: MapColorProfile | null,
): StyleSpecification {
  if (!profile || Object.keys(profile.tokens).length === 0) return base
  const clone = JSON.parse(JSON.stringify(base)) as StyleSpecification & {
    layers?: MutableLayer[]
  }
  const layers = clone.layers ?? []
  const byId = new Map<string, MutableLayer>()
  for (const layer of layers) {
    if (layer && typeof layer.id === 'string') byId.set(layer.id, layer)
  }
  const tokenColor = (tokenId: string): string | null =>
    normalizeHexColor(profile.tokens[tokenId])
  const setPaint = (layerId: string, property: string, tokenId: string) => {
    const color = tokenColor(tokenId)
    if (!color) return
    const layer = byId.get(layerId)
    if (!layer) return
    if (!layer.paint) layer.paint = {}
    layer.paint[property] = color
  }
  const setMany = (layerIds: string[], property: string, tokenId: string) => {
    for (const layerId of layerIds) setPaint(layerId, property, tokenId)
  }

  setPaint('background', 'background-color', 'background')
  setPaint('residential', 'fill-color', 'residential')
  setPaint('landcover-wood', 'fill-color', 'wood')
  setPaint('landcover-grass', 'fill-color', 'grass')
  setPaint('landcover-sand', 'fill-color', 'sand')
  setPaint('park', 'fill-color', 'park')
  setPaint('water', 'fill-color', 'water')
  setPaint('water-outline', 'line-color', 'waterOutline')
  setPaint('waterway', 'line-color', 'waterway')
  setPaint('building', 'fill-color', 'building')
  setPaint('building-3d', 'fill-extrusion-color', 'building')
  setPaint('building', 'fill-outline-color', 'buildingOutline')
  setPaint('building-outline', 'line-color', 'buildingOutline')
  setPaint('boundary', 'line-color', 'boundary')
  setPaint('road-major', 'line-color', 'roadMajor')
  setPaint('road-major-casing', 'line-color', 'roadMajorCasing')
  setPaint('road-secondary', 'line-color', 'roadSecondary')
  setPaint('road-secondary-casing', 'line-color', 'roadSecondaryCasing')
  setPaint('road-tertiary', 'line-color', 'roadTertiary')
  setPaint('road-tertiary-casing', 'line-color', 'roadTertiaryCasing')
  setPaint('road-minor', 'line-color', 'roadMinor')
  setPaint('road-minor-casing', 'line-color', 'roadMinorCasing')

  const roadLabels = [
    'road-label-major',
    'road-label-secondary',
    'road-label-tertiary',
    'road-label-minor',
  ]
  const placeLabels = [
    'place-city',
    'place-town',
    'place-village',
    'place-state',
  ]
  const allLabels = ['water-label', ...roadLabels, ...placeLabels]
  setPaint('water-label', 'text-color', 'labelWater')
  setMany(roadLabels, 'text-color', 'labelRoad')
  setMany(placeLabels, 'text-color', 'labelPlace')
  setMany(allLabels, 'text-halo-color', 'labelHalo')

  setPaint('topographic-hillshade', 'hillshade-shadow-color', 'hillshadeShadow')
  setPaint('topographic-hillshade', 'hillshade-highlight-color', 'hillshadeHighlight')
  setPaint('topographic-hillshade', 'hillshade-accent-color', 'hillshadeAccent')
  setPaint('route', 'line-color', ROUTE_TOKEN_ID)
  setPaint('route-glow', 'line-color', ROUTE_TOKEN_ID)
  return clone
}
