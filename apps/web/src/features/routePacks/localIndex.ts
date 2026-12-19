import {
  ROUTE_PACKS_INDEX_KEY,
  bboxArea,
  bboxContains,
  parseRoutePackCatalog,
  type InstalledRoutePack,
  type RoutePackBBox,
  type RoutePackCatalogEntry,
} from './types'

function readJson<T>(key: string): T | null {
  if (typeof window === 'undefined' || !window.localStorage) return null
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return null
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

function isInstalledPack(value: unknown): value is InstalledRoutePack {
  if (!value || typeof value !== 'object') return false
  const pack = value as Partial<InstalledRoutePack>
  return (
    typeof pack.id === 'string' &&
    pack.id.length > 0 &&
    typeof pack.version === 'string' &&
    typeof pack.slug === 'string' &&
    typeof pack.nameEs === 'string' &&
    typeof pack.nameEn === 'string' &&
    typeof pack.country === 'string' &&
    typeof pack.installedAt === 'number' &&
    Boolean(pack.bbox) &&
    Boolean(pack.web) &&
    typeof pack.web?.tilesUrl === 'string' &&
    typeof pack.web?.tilesSizeBytes === 'number' &&
    typeof pack.web?.tilesSha256 === 'string'
  )
}

export function readInstalledRoutePacks(): InstalledRoutePack[] {
  const raw = readJson<unknown>(ROUTE_PACKS_INDEX_KEY)
  if (!Array.isArray(raw)) return []
  return raw.filter(isInstalledPack)
}

function writeInstalledRoutePacks(packs: InstalledRoutePack[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return
  try {
    window.localStorage.setItem(ROUTE_PACKS_INDEX_KEY, JSON.stringify(packs))
  } catch {
    // Si el navegador bloquea localStorage, la instalación sigue en OPFS
    // pero no se recordará tras recargar.
  }
  try {
    window.dispatchEvent(new CustomEvent('nortia:route-packs-changed'))
  } catch {
    // Sin window (pruebas) no hace falta avisar.
  }
}

export function upsertInstalledRoutePack(pack: InstalledRoutePack): void {
  const rest = readInstalledRoutePacks().filter((item) => item.id !== pack.id)
  writeInstalledRoutePacks([...rest, pack])
}

export function removeInstalledRoutePack(packId: string): void {
  writeInstalledRoutePacks(
    readInstalledRoutePacks().filter((item) => item.id !== packId),
  )
}

export function findInstalledRoutePackForPoints(
  points: Array<{ lat: number; lng: number }>,
): InstalledRoutePack | null {
  if (points.length < 2) return null
  return (
    readInstalledRoutePacks()
      .filter((pack) =>
        points.every((point) => bboxContains(pack.bbox, point)),
      )
      .sort((a, b) => bboxArea(a.bbox) - bboxArea(b.bbox))[0] ?? null
  )
}

export function installedFromCatalogEntry(
  entry: RoutePackCatalogEntry,
  installedAt = Date.now(),
): InstalledRoutePack | null {
  if (!entry.web) return null
  return {
    id: entry.id,
    slug: entry.slug,
    nameEs: entry.nameEs,
    nameEn: entry.nameEn,
    country: entry.country,
    version: entry.version,
    bbox: entry.bbox as RoutePackBBox,
    web: entry.web,
    installedAt,
  }
}

export function parseCatalogJson(text: string): RoutePackCatalogEntry[] {
  return parseRoutePackCatalog(JSON.parse(text) as unknown)
}
