import type { BBox, POI, POICategory, POIRequestResult } from './types'

const configuredEndpoint = import.meta.env.VITE_OVERPASS_URL?.trim()

/**
 * Instancias públicas de Overpass. No necesitan clave; si una está ocupada,
 * probamos la siguiente. En simple: son las oficinas que responden con los
 * lugares de OpenStreetMap.
 *
 * Reciben la zona del mapa que se está mirando, así que solo usamos la
 * instancia principal de FOSSGIS y una europea de respaldo. Se puede cambiar
 * con VITE_OVERPASS_URL.
 */
export const OVERPASS_ENDPOINTS = configuredEndpoint
  ? [configuredEndpoint]
  : [
      'https://overpass-api.de/api/interpreter',
      'https://overpass.private.coffee/api/interpreter',
    ]

export class POIRequestError extends Error {
  code: 'overpassUnavailable' | 'overpassBusy' | 'overpassBadRequest'

  constructor(code: POIRequestError['code']) {
    super(code)
    this.name = 'POIRequestError'
    this.code = code
  }
}

type OverpassElement = {
  type?: string
  id?: number
  lat?: number
  lon?: number
  center?: { lat?: number; lon?: number }
  tags?: Record<string, string>
}

type OverpassResponse = {
  elements?: OverpassElement[]
}

function escapeOverpass(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/[\r\n]/g, ' ')
}

function formatCoordinate(value: number): string {
  return Number(value.toFixed(6)).toString()
}

/**
 * Construye una consulta Overpass para las categorías activas.
 * El orden del recuadro es sur, oeste, norte, este.
 */
export function buildOverpassQuery(
  bbox: BBox,
  categories: POICategory[],
  limit: number,
): string | null {
  const [west, south, east, north] = bbox
  const bounds = [
    formatCoordinate(south),
    formatCoordinate(west),
    formatCoordinate(north),
    formatCoordinate(east),
  ].join(',')

  const clauses: string[] = []
  const seen = new Set<string>()

  for (const category of categories) {
    for (const [key, values] of Object.entries(category.osm_tags)) {
      for (const value of values) {
        const clause = `nwr["${escapeOverpass(key)}"="${escapeOverpass(value)}"](${bounds});`
        if (seen.has(clause)) continue
        seen.add(clause)
        clauses.push(`  ${clause}`)
      }
    }
  }

  if (!clauses.length) return null

  const safeLimit = Math.max(1, Math.min(Math.floor(limit), 500))
  return `[out:json][timeout:25];\n(\n${clauses.join('\n')}\n);\nout center tags ${safeLimit};`
}

/**
 * Convierte la respuesta de Overpass en lugares simples para la app.
 * Descarta datos incompletos y limita el total según el perfil del dispositivo.
 */
export function normalizeOverpassResponse(
  response: OverpassResponse,
  categories: POICategory[],
  limit: number,
): POI[] {
  if (limit <= 0) return []

  const tagToCategory = new Map<string, string>()

  for (const category of categories) {
    for (const [key, values] of Object.entries(category.osm_tags)) {
      for (const value of values) {
        tagToCategory.set(`${key}\u0000${value}`, category.slug)
      }
    }
  }

  const pois: POI[] = []
  const seen = new Set<string>()

  for (const element of response.elements ?? []) {
    if (!element.id || !element.type) continue

    const latitude = element.lat ?? element.center?.lat
    const longitude = element.lon ?? element.center?.lon
    if (
      typeof latitude !== 'number' ||
      typeof longitude !== 'number' ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      continue
    }

    const tags = element.tags ?? {}
    let category: string | undefined

    for (const [key, value] of Object.entries(tags)) {
      category = tagToCategory.get(`${key}\u0000${value}`)
      if (category) break
    }

    if (!category) continue

    const id = `${element.type}/${element.id}`
    if (seen.has(id)) continue
    seen.add(id)

    pois.push({
      id,
      osmType: element.type as POI['osmType'],
      osmId: element.id,
      category,
      longitude,
      latitude,
      tags,
    })

    if (pois.length >= limit) break
  }

  return pois
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

/**
 * Pide los lugares de una zona a Overpass. La app guarda la respuesta
 * 5 minutos para no repetir consultas al mover el mapa.
 */
export async function fetchPOIs(
  bbox: BBox,
  categories: POICategory[],
  signal: AbortSignal,
  limit = 150,
): Promise<POIRequestResult> {
  const query = buildOverpassQuery(bbox, categories, limit)
  if (!query) return { pois: [], endpoint: OVERPASS_ENDPOINTS[0] ?? '' }

  let lastError: unknown = null

  for (const endpoint of OVERPASS_ENDPOINTS) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const requestSignal =
          typeof AbortSignal.timeout === 'function' &&
          typeof AbortSignal.any === 'function'
            ? AbortSignal.any([signal, AbortSignal.timeout(15_000)])
            : signal

        const response = await fetch(endpoint, {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: new URLSearchParams({ data: query }),
          signal: requestSignal,
        })

        if (!response.ok) {
          if (response.status === 400) {
            throw new POIRequestError('overpassBadRequest')
          }
          lastError = new POIRequestError(
            response.status === 429 ? 'overpassBusy' : 'overpassUnavailable',
          )
          if (attempt === 0) {
            await wait(600)
            continue
          }
          break
        }

        const contentType = response.headers.get('content-type') ?? ''
        if (!contentType.includes('json')) {
          lastError = new POIRequestError('overpassBusy')
          if (attempt === 0) {
            await wait(600)
            continue
          }
          break
        }

        const body = (await response.json()) as OverpassResponse
        return {
          pois: normalizeOverpassResponse(body, categories, limit),
          endpoint,
        }
      } catch (error) {
        if (isAbortError(error)) throw error
        if (
          error instanceof POIRequestError &&
          error.code === 'overpassBadRequest'
        ) {
          throw error
        }
        lastError = error

        const timedOut =
          error instanceof DOMException && error.name === 'TimeoutError'
        if (attempt === 0 && !timedOut) {
          await wait(600)
          continue
        }
        break
      }
    }
  }

  if (lastError instanceof POIRequestError) throw lastError
  throw new POIRequestError('overpassUnavailable')
}
