import { OFFLINE_CANONICAL_ORIGIN } from './constants'

export type OfflineCacheKind = 'vector' | 'satellite' | 'dem'

export function tileCacheKey(
  kind: OfflineCacheKind,
  z: number,
  x: number,
  y: number,
): string {
  return `${OFFLINE_CANONICAL_ORIGIN}/${kind}/${z}/${x}/${y}`
}

export function glyphCacheKey(fontstack: string, range: string): string {
  return `${OFFLINE_CANONICAL_ORIGIN}/glyph/${fontstack}/${range}.pbf`
}

/**
 * Convierte una URL `nortia://...` de MapLibre en la clave canónica que
 * guardamos en Cache API. Así el estilo offline y la descarga usan la misma
 * dirección aunque el proveedor original cambie.
 */
export function nortiaUrlToCacheKey(url: string): string | null {
  if (!url.startsWith('nortia://')) return null
  const rest = url.slice('nortia://'.length)
  if (!rest) return null
  return `${OFFLINE_CANONICAL_ORIGIN}/${rest}`
}

export function cacheKeyToNortiaUrl(key: string): string | null {
  if (!key.startsWith(`${OFFLINE_CANONICAL_ORIGIN}/`)) return null
  return `nortia://${key.slice(OFFLINE_CANONICAL_ORIGIN.length + 1)}`
}
