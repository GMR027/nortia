import { z } from 'zod'

export type RoutePackBBox = {
  minLat: number
  minLng: number
  maxLat: number
  maxLng: number
}

export type RoutePackWebInfo = {
  tilesUrl: string
  tilesSizeBytes: number
  tilesSha256: string
}

export type RoutePackCatalogEntry = {
  id: string
  slug: string
  nameEs: string
  nameEn: string
  country: string
  version: string
  bbox: RoutePackBBox
  sizeBytes: number
  sha256: string
  file: string
  url: string
  builtAt?: string
  modes: string[]
  web?: RoutePackWebInfo
}

export type InstalledRoutePack = {
  id: string
  slug: string
  nameEs: string
  nameEn: string
  country: string
  version: string
  bbox: RoutePackBBox
  web: RoutePackWebInfo
  installedAt: number
}

export const ROUTE_PACKS_INDEX_KEY = 'nortia.route-packs.index.v1'
export const ROUTE_PACKS_CATALOG_CACHE_KEY = 'nortia.route-packs.catalog.v1'
export const ROUTE_PACKS_OPFS_DIR = 'nortia-route-packs'

const bboxSchema = z.object({
  min_lat: z.number(),
  min_lng: z.number(),
  max_lat: z.number(),
  max_lng: z.number(),
})

const webSchema = z.object({
  tiles_url: z.string().min(1),
  tiles_size_bytes: z.number().int().positive(),
  tiles_sha256: z.string().regex(/^[0-9a-f]{64}$/i),
})

const regionSchema = z.object({
  id: z.string().min(1),
  slug: z.string().optional(),
  name_es: z.string().min(1),
  name_en: z.string().optional(),
  country: z.string().optional(),
  version: z.string().min(1),
  bbox: bboxSchema,
  size_bytes: z.number().int().nonnegative(),
  sha256: z.string(),
  file: z.string().optional(),
  url: z.string().optional(),
  built_at: z.string().nullable().optional(),
  modes: z.array(z.string()).optional(),
  web: webSchema.optional(),
})

const catalogSchema = z.object({
  schema_version: z.number().optional(),
  version: z.string().optional(),
  generated_at: z.string().optional(),
  regions: z.array(regionSchema),
})

export function parseRoutePackCatalog(value: unknown): RoutePackCatalogEntry[] {
  const parsed = catalogSchema.parse(value)
  return parsed.regions.map((region) => ({
    id: region.id,
    slug: region.slug ?? region.id,
    nameEs: region.name_es,
    nameEn: region.name_en ?? region.name_es,
    country: region.country ?? '',
    version: region.version,
    bbox: {
      minLat: region.bbox.min_lat,
      minLng: region.bbox.min_lng,
      maxLat: region.bbox.max_lat,
      maxLng: region.bbox.max_lng,
    },
    sizeBytes: region.size_bytes,
    sha256: region.sha256,
    file: region.file ?? '',
    url: region.url ?? '',
    builtAt: region.built_at ?? undefined,
    modes: region.modes ?? [],
    web: region.web
      ? {
          tilesUrl: region.web.tiles_url,
          tilesSizeBytes: region.web.tiles_size_bytes,
          tilesSha256: region.web.tiles_sha256,
        }
      : undefined,
  }))
}

export function bboxContains(
  bbox: RoutePackBBox,
  point: { lat: number; lng: number },
): boolean {
  return (
    point.lat >= bbox.minLat &&
    point.lat <= bbox.maxLat &&
    point.lng >= bbox.minLng &&
    point.lng <= bbox.maxLng
  )
}

export function bboxArea(bbox: RoutePackBBox): number {
  return (bbox.maxLat - bbox.minLat) * (bbox.maxLng - bbox.minLng)
}

export function routePackDisplayName(
  pack: { nameEs: string; nameEn: string },
  language: string,
): string {
  return language === 'en'
    ? pack.nameEn.trim() || pack.nameEs
    : pack.nameEs.trim() || pack.nameEn
}

export function routePackFileName(pack: {
  id: string
  version: string
}): string {
  const safeId = pack.id.replace(/[^a-zA-Z0-9._-]/g, '_')
  const safeVersion = pack.version.replace(/[^a-zA-Z0-9._-]/g, '_')
  return `${safeId}-${safeVersion}.tiles.tar`
}

export function resolveRoutePackUrl(url: string): string {
  if (/^https?:\/\//i.test(url)) return url
  const base =
    typeof window !== 'undefined' && window.location
      ? window.location.origin
      : 'http://localhost'
  return new URL(url, base).toString()
}
