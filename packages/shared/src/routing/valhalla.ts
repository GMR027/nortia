import { z } from 'zod'

/**
 * Modos de viaje que ya existen en la base de datos de Nortia.
 * En esta parte la app solo usa walk, bike y car; el resto queda mapeado
 * para cuando se activen sus pantallas.
 */
export type TravelMode =
  | 'walk'
  | 'bike'
  | 'car'
  | 'truck'
  | 'motorcycle'
  | 'ebike'

/** Perfiles de costing que entiende Valhalla. */
export type ValhallaProfile =
  | 'pedestrian'
  | 'bicycle'
  | 'auto'
  | 'truck'
  | 'motorcycle'

/** Modos que la app muestra en esta fase. */
export const ACTIVE_TRAVEL_MODES = [
  'walk',
  'bike',
  'car',
  'truck',
  'ebike',
] as const
export type ActiveTravelMode = (typeof ACTIVE_TRAVEL_MODES)[number]

/**
 * Traducción de los modos de Nortia a los perfiles de Valhalla.
 * La bici eléctrica no es un perfil aparte: usa bicycle y evita las cuestas
 * con use_hills=0 para cuidar la batería.
 */
export const VALHALLA_PROFILE: Record<TravelMode, ValhallaProfile> = {
  walk: 'pedestrian',
  bike: 'bicycle',
  car: 'auto',
  truck: 'truck',
  motorcycle: 'motorcycle',
  ebike: 'bicycle',
}

export const DEFAULT_VALHALLA_URL = 'http://localhost:8002'

/**
 * Hora local en el formato que entiende Valhalla.
 * En simple: “2026-12-11T13:30” para que Valhalla sepa a qué hora salimos.
 * Si no se indica `timeZone`, se usa la zona horaria del dispositivo.
 */
export function formatLocalDateTime(
  date: Date = new Date(),
  timeZone?: string,
): string {
  if (Number.isNaN(date.getTime())) {
    throw new ValhallaError(
      'invalidInput',
      'La fecha de salida no es válida.',
    )
  }

  const parts = new Intl.DateTimeFormat('en-CA', {
    ...(timeZone ? { timeZone } : {}),
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)

  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '00'

  return `${value('year')}-${value('month')}-${value('day')}T${value('hour')}:${value('minute')}`
}

export type RoutePoint = {
  lat: number
  lng: number
  /** Nombre opcional para que las indicaciones digan “Llegaste a …”. */
  name?: string
}

export type ValhallaLocalRouter = (
  path: string,
  body: Record<string, unknown>,
  options: ValhallaRequestOptions,
) => Promise<unknown | null> | unknown | null

export type ValhallaRequestOptions = {
  /** Por defecto http://localhost:8002. En la app se usa /valhalla (proxy). */
  baseUrl?: string
  /**
   * Motor local opcional. Si devuelve una respuesta, no se llama al servidor;
   * si devuelve null, se sigue con la petición HTTP normal.
   */
  localRouter?: ValhallaLocalRouter
  language?: 'es' | 'en'
  units?: 'kilometers' | 'miles'
  costingOptions?: Record<string, Record<string, unknown>>
  /** Solo para route(): rutas alternativas que puede devolver Valhalla. */
  alternates?: number
  /** Metros entre muestras de elevación. Requiere datos de elevación. */
  elevationInterval?: number
  /**
   * Hora local de salida. Valhalla la usa para aplicar tráfico histórico
   * cuando el grafo tiene un dataset de velocidades.
   */
  dateTime?: Date | string
  /** 1 = salir a esa hora; 2 = llegar a esa hora. */
  dateTimeType?: 1 | 2
  /** Pide a Valhalla los carriles recomendados de cada maniobra. */
  turnLanes?: boolean
  timeoutMs?: number
  signal?: AbortSignal
}

export type ValhallaErrorCode =
  | 'invalidInput'
  | 'unavailable'
  | 'timeout'
  | 'cancelled'
  | 'badRequest'
  | 'noRoute'
  | 'offlineMissingPack'

export class ValhallaError extends Error {
  readonly code: ValhallaErrorCode
  readonly status?: number
  readonly details?: string

  constructor(
    code: ValhallaErrorCode,
    message: string,
    options: { status?: number; details?: string; cause?: unknown } = {},
  ) {
    super(message, { cause: options.cause })
    this.name = 'ValhallaError'
    this.code = code
    this.status = options.status
    this.details = options.details
  }
}

export type ValhallaSummary = {
  length: number
  time: number
}

export type ValhallaLocation = {
  lat: number
  lon: number
  /** Solo en optimized_route: índice original de la parada. */
  original_index?: number
  type?: string
  name?: string
  street?: string
}

/**
 * Carril que devuelve Valhalla cuando se pide `turn_lanes`.
 * `directions`, `valid` y `active` son máscaras de bits.
 */
export type ValhallaLane = {
  directions?: number
  valid?: number
  active?: number
  [key: string]: unknown
}

export type ValhallaManeuver = {
  type?: number
  instruction?: string
  verbal_pre_transition_instruction?: string
  /** La siguiente maniobra llega enseguida y la frase ya la incluye. */
  verbal_multi_cue?: boolean
  verbal_post_transition_instruction?: string
  /** Kilómetros, igual que el resumen de Valhalla. */
  length?: number
  time?: number
  begin_shape_index?: number
  end_shape_index?: number
  street_names?: string[]
  begin_street_names?: string[]
  end_street_names?: string[]
  roundabout_exit_count?: number
  /** Presente si Valhalla lo expone; si no, se detecta con trace_attributes. */
  tunnel?: boolean
  bridge?: boolean
  lanes?: ValhallaLane[]
  [key: string]: unknown
}

export type ValhallaTraceEdge = {
  bridge?: boolean
  tunnel?: boolean
  begin_shape_index?: number
  end_shape_index?: number
  names?: string[]
  length?: number
  /** Número de carriles si OSM lo tiene etiquetado. */
  lanes?: number | string | null
  /** Jerarquía vial: motorway, primary, secondary, residential… */
  road_class?: string | null
  /** Límite publicado en km/h; “unlimited” si la vía no tiene. */
  speed_limit?: number | string | null
  [key: string]: unknown
}

export type ValhallaTraceAttributes = {
  edges?: ValhallaTraceEdge[]
  units?: string
  [key: string]: unknown
}

export type ValhallaLeg = {
  shape: string
  summary: ValhallaSummary
  maneuvers?: ValhallaManeuver[]
  elevation_interval?: number
  elevation?: number[]
}

export type ValhallaTrip = {
  locations: ValhallaLocation[]
  legs: ValhallaLeg[]
  summary: ValhallaSummary
  status?: number
  units?: string
  language?: string
}

export type ValhallaAlternateRoute = {
  trip: ValhallaTrip
}

export type ValhallaRoute = {
  trip: ValhallaTrip
  alternates?: ValhallaAlternateRoute[]
  id?: string
}

export type ValhallaOptimizedRoute = ValhallaRoute

export type ValhallaIsochroneFeature = {
  type: 'Feature'
  properties: Record<string, unknown>
  geometry: {
    type: string
    coordinates: unknown
  }
}

export type ValhallaIsochrone = {
  type: 'FeatureCollection'
  features: ValhallaIsochroneFeature[]
  properties?: Record<string, unknown>
}

/**
 * Desnivel positivo acumulado de una ruta.
 * Valhalla devuelve elevaciones por tramo; sumamos solo las subidas.
 * Devuelve null si falta la elevación en algún tramo.
 */
export function totalAscent(trip: ValhallaTrip): number | null {
  const legs = trip.legs.filter((leg) => leg.shape.length > 0)

  if (legs.length === 0) return null

  let ascent = 0

  for (const leg of legs) {
    if (!leg.elevation || leg.elevation.length < 2) return null

    for (let index = 1; index < leg.elevation.length; index += 1) {
      const delta = leg.elevation[index] - leg.elevation[index - 1]
      if (delta > 0) ascent += delta
    }
  }

  return Math.round(ascent)
}

const pointSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  name: z.string().trim().min(1).max(120).optional(),
})

function resolveProfile(mode: TravelMode): ValhallaProfile {
  const profile = VALHALLA_PROFILE[mode]

  if (!profile) {
    throw new ValhallaError(
      'invalidInput',
      `El modo de viaje "${String(mode)}" no es válido.`,
    )
  }

  return profile
}

function validatePoints(points: RoutePoint[], minimum: number): RoutePoint[] {
  if (!Array.isArray(points) || points.length < minimum) {
    throw new ValhallaError(
      'invalidInput',
      `Se necesitan al menos ${minimum} puntos para calcular la ruta.`,
    )
  }

  return points.map((point, index) => {
    const parsed = pointSchema.safeParse(point)

    if (!parsed.success) {
      throw new ValhallaError(
        'invalidInput',
        `El punto ${index + 1} no tiene coordenadas válidas.`,
        { details: parsed.error.message },
      )
    }

    return parsed.data
  })
}

function toValhallaLocation(point: RoutePoint) {
  return {
    lat: point.lat,
    lon: point.lng,
    ...(point.name ? { name: point.name } : {}),
  }
}

function directionsOptions(options: ValhallaRequestOptions) {
  return {
    units: options.units ?? 'kilometers',
    language: options.language === 'en' ? 'en-US' : 'es-ES',
    ...(options.turnLanes ? { turn_lanes: true } : {}),
  }
}

function dateTimeOptions(options: ValhallaRequestOptions) {
  if (options.dateTime === undefined) return undefined

  const value =
    typeof options.dateTime === 'string'
      ? options.dateTime.trim()
      : formatLocalDateTime(options.dateTime)

  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) {
    throw new ValhallaError(
      'invalidInput',
      'La hora de salida debe tener el formato AAAA-MM-DDTHH:MM.',
    )
  }

  return {
    type: options.dateTimeType ?? 1,
    value,
  }
}

function costingOptionsFor(
  mode: TravelMode,
  options: ValhallaRequestOptions,
): Record<string, Record<string, unknown>> | undefined {
  const profile = resolveProfile(mode)
  const configured = options.costingOptions?.[profile]

  if (mode !== 'ebike') {
    return options.costingOptions
  }

  return {
    ...options.costingOptions,
    [profile]: {
      ...configured,
      use_hills: 0,
    },
  }
}

async function post<T>(
  path: string,
  body: unknown,
  options: ValhallaRequestOptions,
  defaultTimeoutMs: number,
): Promise<T> {
  if (options.signal?.aborted) {
    throw new ValhallaError('cancelled', 'La petición a Valhalla se canceló.')
  }

  if (options.localRouter) {
    const localResult = await options.localRouter(
      path,
      body as Record<string, unknown>,
      options,
    )

    if (localResult !== null && localResult !== undefined) {
      return localResult as T
    }
  }

  const baseUrl = (options.baseUrl ?? DEFAULT_VALHALLA_URL).replace(/\/+$/, '')
  const timeoutMs = options.timeoutMs ?? defaultTimeoutMs
  const controller = new AbortController()
  let timedOut = false

  const timeout = setTimeout(() => {
    timedOut = true
    controller.abort(new DOMException('Valhalla timeout', 'TimeoutError'))
  }, timeoutMs)

  const onAbort = () => controller.abort(options.signal?.reason)

  if (options.signal) {
    if (options.signal.aborted) {
      controller.abort(options.signal.reason)
    } else {
      options.signal.addEventListener('abort', onAbort, { once: true })
    }
  }

  try {
    const response = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    })

    const text = await response.text()
    let data: unknown = null

    try {
      data = text ? JSON.parse(text) : null
    } catch {
      data = null
    }

    if (!response.ok) {
      const payload = data as { error?: string; error_code?: number } | null
      const details =
        payload?.error ?? (text ? text.slice(0, 240) : undefined)
      const code: ValhallaErrorCode =
        response.status >= 500
          ? 'unavailable'
          : details &&
              /unconnected|unreachable|no path|no route|no suitable edges|could not find/i.test(
                details,
              )
            ? 'noRoute'
            : 'badRequest'

      throw new ValhallaError(
        code,
        `Valhalla respondió con el código ${response.status}.`,
        { status: response.status, details },
      )
    }

    if (data === null) {
      throw new ValhallaError(
        'badRequest',
        'Valhalla devolvió una respuesta vacía o inválida.',
      )
    }

    return data as T
  } catch (error) {
    if (error instanceof ValhallaError) {
      throw error
    }

    if (timedOut) {
      throw new ValhallaError(
        'timeout',
        'Valhalla tardó demasiado en responder.',
        { cause: error },
      )
    }

    if (controller.signal.aborted) {
      throw new ValhallaError(
        'cancelled',
        'La petición a Valhalla se canceló.',
        { cause: error },
      )
    }

    throw new ValhallaError(
      'unavailable',
      'No se pudo conectar con Valhalla.',
      { cause: error },
    )
  } finally {
    clearTimeout(timeout)
    options.signal?.removeEventListener('abort', onAbort)
  }
}

/**
 * Ruta ordenada entre dos o más puntos.
 * En simple: pide a Valhalla cómo llegar del primer punto al último,
 * pasando por las paradas intermedias en el orden recibido.
 */
export async function route(
  points: RoutePoint[],
  mode: TravelMode,
  options: ValhallaRequestOptions = {},
): Promise<ValhallaRoute> {
  const safePoints = validatePoints(points, 2)
  const costing = costingOptionsFor(mode, options)
  const dateTime = dateTimeOptions(options)

  return post<ValhallaRoute>(
    '/route',
    {
      locations: safePoints.map(toValhallaLocation),
      costing: resolveProfile(mode),
      directions_options: directionsOptions(options),
      ...(costing ? { costing_options: costing } : {}),
      ...(dateTime ? { date_time: dateTime } : {}),
      ...(options.alternates !== undefined
        ? { alternates: options.alternates }
        : {}),
      ...(options.elevationInterval !== undefined
        ? { elevation_interval: options.elevationInterval }
        : {}),
    },
    options,
    20_000,
  )
}

/**
 * Atributos de la geometría de una ruta: túneles, puentes y nombres de vía.
 * Es una consulta best-effort para la vista de maniobra; si falla, la
 * navegación sigue sin bloquearse.
 */
export async function traceRouteSurfaces(
  shape: string,
  mode: TravelMode,
  options: ValhallaRequestOptions = {},
): Promise<ValhallaTraceAttributes> {
  if (typeof shape !== 'string' || shape.trim().length === 0) {
    throw new ValhallaError(
      'invalidInput',
      'La geometría de la ruta está vacía.',
    )
  }

  return post<ValhallaTraceAttributes>(
    '/trace_attributes',
    {
      encoded_polyline: shape,
      costing: resolveProfile(mode),
      shape_match: 'map_snap',
      radius: 50,
      filters: {
        action: 'include',
        attributes: [
          'edge.bridge',
          'edge.tunnel',
          'edge.begin_shape_index',
          'edge.end_shape_index',
          'edge.names',
          'edge.lanes',
          'edge.road_class',
          'edge.speed_limit',
        ],
      },
    },
    options,
    8_000,
  )
}

/**
 * Ruta optimizada (TSP): reordena las paradas intermedias.
 * El primer y el último punto nunca cambian. Con 3 puntos totales no hay
 * nada que reordenar; la prueba real usa origen + 3 paradas + destino.
 */
export async function optimizedRoute(
  points: RoutePoint[],
  mode: TravelMode,
  options: ValhallaRequestOptions = {},
): Promise<ValhallaOptimizedRoute> {
  const safePoints = validatePoints(points, 3)
  const costing = costingOptionsFor(mode, options)
  const dateTime = dateTimeOptions(options)

  return post<ValhallaOptimizedRoute>(
    '/optimized_route',
    {
      locations: safePoints.map(toValhallaLocation),
      costing: resolveProfile(mode),
      directions_options: directionsOptions(options),
      ...(costing ? { costing_options: costing } : {}),
      ...(dateTime ? { date_time: dateTime } : {}),
      ...(options.elevationInterval !== undefined
        ? { elevation_interval: options.elevationInterval }
        : {}),
    },
    options,
    60_000,
  )
}

/**
 * Isocrona: zona alcanzable desde un punto en un tiempo máximo.
 * `time` se expresa en minutos y Valhalla devuelve GeoJSON de polígonos.
 */
export async function isochrone(
  lat: number,
  lng: number,
  mode: TravelMode,
  time: number,
  options: ValhallaRequestOptions = {},
): Promise<ValhallaIsochrone> {
  const [point] = validatePoints([{ lat, lng }], 1)

  if (!Number.isFinite(time) || time <= 0 || time > 120) {
    throw new ValhallaError(
      'invalidInput',
      'El tiempo de la isocrona debe estar entre 1 y 120 minutos.',
    )
  }

  const costing = costingOptionsFor(mode, options)

  return post<ValhallaIsochrone>(
    '/isochrone',
    {
      locations: [toValhallaLocation(point)],
      costing: resolveProfile(mode),
      contours: [{ time, color: '1e88e5' }],
      polygons: true,
      denoise: 1,
      ...(costing ? { costing_options: costing } : {}),
    },
    options,
    60_000,
  )
}
