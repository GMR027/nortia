export type GeocodeArea = {
  city: string
  state?: string
}

export type GeocodeResult = {
  id: string
  label: string
  detail?: string
  lat: number
  lng: number
  type?: string
  area?: GeocodeArea
}

export type GeocodeOptions = {
  language: 'es' | 'en'
  signal?: AbortSignal
  viewbox?: [number, number, number, number]
}

export type GeocodeErrorCode = 'unavailable' | 'rateLimited' | 'cancelled'

export class GeocodeError extends Error {
  readonly code: GeocodeErrorCode

  constructor(code: GeocodeErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options)
    this.name = 'GeocodeError'
    this.code = code
  }
}

type NominatimItem = {
  place_id?: number
  osm_type?: string
  osm_id?: number
  lat?: string
  lon?: string
  display_name?: string
  name?: string
  type?: string
  address?: Record<string, string>
}

const NOMINATIM_URL =
  import.meta.env.VITE_NOMINATIM_URL?.trim() ||
  'https://nominatim.openstreetmap.org'

const MIN_QUERY_LENGTH = 3
const MAX_RESULTS = 5
const MAX_CACHE_ENTRIES = 50
// El servicio público pide como mucho una petición por segundo.
const REQUEST_INTERVAL_MS = import.meta.env.VITE_NOMINATIM_URL?.trim()
  ? 0
  : 1_000

const cache = new Map<string, GeocodeResult[]>()
let lastRequestAt = 0

/** Limpia la caché y el límite de peticiones. Útil en pruebas y al cambiar de idioma. */
export function resetNominatimCache(): void {
  cache.clear()
  lastRequestAt = 0
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve()

  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new GeocodeError('cancelled', 'Búsqueda cancelada.'))
      return
    }

    const onAbort = () => {
      clearTimeout(timer)
      reject(new GeocodeError('cancelled', 'Búsqueda cancelada.'))
    }

    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)

    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

function cacheKey(
  query: string,
  options: GeocodeOptions,
): string {
  return [
    options.language,
    query.toLocaleLowerCase(options.language),
    options.viewbox?.join(',') ?? '',
  ].join('|')
}

const LOCALITY_KEYS = [
  'city',
  'town',
  'village',
  'hamlet',
  'municipality',
] as const
const REGION_KEYS = ['state', 'region', 'province', 'county'] as const

function pickAddressPart(
  address: Record<string, string>,
  keys: readonly string[],
): string | undefined {
  for (const key of keys) {
    const value = address[key]?.trim()
    if (value) return value
  }
  return undefined
}

/**
 * Resume la localidad y la región de una respuesta de Nominatim.
 * Si ciudad y estado se llaman igual (p. ej. Ciudad de México), no los repite.
 */
export function areaFromAddress(
  address: Record<string, string> | undefined,
): GeocodeArea | undefined {
  if (!address) return undefined

  const locality = pickAddressPart(address, LOCALITY_KEYS)
  const region = pickAddressPart(address, REGION_KEYS)

  if (!locality) return region ? { city: region } : undefined
  if (!region) return { city: locality }
  if (locality.toLowerCase() === region.toLowerCase()) {
    return { city: locality }
  }

  return { city: locality, state: region }
}

function addressDetail(address: Record<string, string> | undefined): string | undefined {
  if (!address) return undefined

  const parts = [
    address.city,
    address.town,
    address.village,
    address.municipality,
    address.state,
    address.country,
  ].filter(Boolean)

  return [...new Set(parts)].join(', ') || undefined
}

function remember(key: string, results: GeocodeResult[]): void {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value
    if (oldest) cache.delete(oldest)
  }
  cache.set(key, results)
}

function mapResult(item: NominatimItem, query: string): GeocodeResult | null {
  const lat = Number(item.lat)
  const lng = Number(item.lon)

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null

  const label = item.name?.trim() || item.display_name?.split(',')[0]?.trim() || query
  const detail =
    addressDetail(item.address) ||
    item.display_name?.split(',').slice(1).join(',').trim() || undefined
  const area = areaFromAddress(item.address)

  return {
    id: String(item.place_id ?? `${item.osm_type ?? 'osm'}/${item.osm_id ?? label}`),
    label,
    ...(detail ? { detail } : {}),
    lat,
    lng,
    ...(item.type ? { type: item.type } : {}),
    ...(area ? { area } : {}),
  }
}

/**
 * Busca lugares con Nominatim.
 * En simple: convierte lo que escribe la persona en coordenadas y nombres.
 * Respeta el límite de una petición por segundo y guarda resultados en caché.
 */
export async function searchPlaces(
  query: string,
  options: GeocodeOptions,
): Promise<GeocodeResult[]> {
  const text = query.trim()

  if (text.length < MIN_QUERY_LENGTH) return []

  const key = cacheKey(text, options)
  const cached = cache.get(key)
  if (cached) return cached

  await delay(
    Math.max(0, REQUEST_INTERVAL_MS - (Date.now() - lastRequestAt)),
    options.signal,
  )
  lastRequestAt = Date.now()

  const params = new URLSearchParams({
    format: 'jsonv2',
    q: text,
    addressdetails: '1',
    limit: String(MAX_RESULTS),
    'accept-language': options.language,
    bounded: '0',
  })

  if (options.viewbox) {
    params.set('viewbox', options.viewbox.join(','))
  }

  let response: Response

  try {
    response = await fetch(`${NOMINATIM_URL}/search?${params.toString()}`, {
      headers: { Accept: 'application/json' },
      signal: options.signal,
    })
  } catch (error) {
    if (options.signal?.aborted) {
      throw new GeocodeError('cancelled', 'Búsqueda cancelada.', {
        cause: error,
      })
    }

    throw new GeocodeError('unavailable', 'No se pudo buscar el lugar.', {
      cause: error,
    })
  }

  if (response.status === 429) {
    throw new GeocodeError(
      'rateLimited',
      'Hay demasiadas búsquedas seguidas. Espera un momento.',
    )
  }

  if (!response.ok) {
    throw new GeocodeError('unavailable', 'No se pudo buscar el lugar.')
  }

  let payload: NominatimItem[]

  try {
    payload = (await response.json()) as NominatimItem[]
  } catch (error) {
    throw new GeocodeError('unavailable', 'La búsqueda devolvió datos inválidos.', {
      cause: error,
    })
  }

  const results = payload
    .map((item) => mapResult(item, text))
    .filter((item): item is GeocodeResult => item !== null)
    .slice(0, MAX_RESULTS)

  remember(key, results)

  return results
}

/**
 * Convierte una coordenada del mapa en un nombre de lugar.
 * Se usa cuando la persona marca un punto directamente en el mapa.
 */
export async function reversePlace(
  lat: number,
  lng: number,
  options: { language: 'es' | 'en'; signal?: AbortSignal },
): Promise<GeocodeResult | null> {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null

  const key = `reverse|${lat.toFixed(5)},${lng.toFixed(5)}|${options.language}`
  const cached = cache.get(key)

  if (cached) return cached[0] ?? null

  await delay(
    Math.max(0, REQUEST_INTERVAL_MS - (Date.now() - lastRequestAt)),
    options.signal,
  )
  lastRequestAt = Date.now()

  const params = new URLSearchParams({
    format: 'jsonv2',
    lat: String(lat),
    lon: String(lng),
    addressdetails: '1',
    'accept-language': options.language,
  })

  let response: Response

  try {
    response = await fetch(`${NOMINATIM_URL}/reverse?${params.toString()}`, {
      headers: { Accept: 'application/json' },
      signal: options.signal,
    })
  } catch (error) {
    if (options.signal?.aborted) {
      throw new GeocodeError('cancelled', 'Búsqueda cancelada.', {
        cause: error,
      })
    }

    throw new GeocodeError('unavailable', 'No se pudo identificar el punto.', {
      cause: error,
    })
  }

  if (response.status === 429) {
    throw new GeocodeError(
      'rateLimited',
      'Hay demasiadas búsquedas seguidas. Espera un momento.',
    )
  }

  if (!response.ok) {
    throw new GeocodeError('unavailable', 'No se pudo identificar el punto.')
  }

  let payload: NominatimItem

  try {
    payload = (await response.json()) as NominatimItem
  } catch (error) {
    throw new GeocodeError(
      'unavailable',
      'La búsqueda devolvió datos inválidos.',
      { cause: error },
    )
  }

  const result = mapResult(payload, `${lat.toFixed(5)}, ${lng.toFixed(5)}`)
  remember(key, result ? [result] : [])

  return result
}
