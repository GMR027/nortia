import type { ManeuverSceneGeometry } from '../maneuverMap'
import { decodePngToRgba } from '../../../lib/png'
import type { LngLatBounds, TerrainData } from './types'
import {
  latToTile,
  lonToTile,
  routeBoundsMeters,
  tileLat,
  tileLng,
  type TileFetcher,
} from './vectorTiles'

/**
 * Terrain Tiles de Mapzen/Amazon Open Data (formato Terrarium).
 * Es un DEM global abierto (CC-BY 4.0, atribución en docs/attribution).
 * Se puede inyectar otra plantilla (p. ej. caché offline) sin tocar el motor.
 */
export const TERRARIUM_TILE_TEMPLATE =
  'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
export const TERRAIN_TILE_ZOOM = 14

const TILE_SIZE = 256

export type DecodedRgbaTile = {
  data: Uint8ClampedArray | Uint8Array
  width: number
  height: number
}

export type TerrainTileDecoder = (
  buffer: ArrayBuffer,
) => Promise<DecodedRgbaTile>

async function defaultFetcher(
  url: string,
  signal?: AbortSignal,
): Promise<ArrayBuffer> {
  const response = await fetch(url, { signal })
  if (!response.ok) {
    throw new Error(`No se pudo descargar el DEM ${url} (${response.status})`)
  }
  return response.arrayBuffer()
}

/** Decodifica un PNG a RGBA sin pasar por canvas cuando es posible. */
export async function decodePngRgba(
  buffer: ArrayBuffer,
): Promise<DecodedRgbaTile> {
  const lossless = await decodePngToRgba(buffer)
  if (lossless) return lossless

  const blob = new Blob([buffer], { type: 'image/png' })
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(blob, {
      colorSpaceConversion: 'none',
    })
    try {
      const canvas = document.createElement('canvas')
      canvas.width = bitmap.width
      canvas.height = bitmap.height
      const context = canvas.getContext('2d', {
        willReadFrequently: true,
        colorSpace: 'srgb',
      })
      if (!context) throw new Error('Canvas 2D no disponible para el DEM')
      context.drawImage(bitmap, 0, 0)
      const image = context.getImageData(0, 0, bitmap.width, bitmap.height)
      return {
        data: image.data,
        width: bitmap.width,
        height: bitmap.height,
      }
    } finally {
      bitmap.close?.()
    }
  }

  // Fallback para navegadores sin createImageBitmap.
  const url = URL.createObjectURL(blob)
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image()
      element.onload = () => resolve(element)
      element.onerror = () => reject(new Error('No se pudo decodificar el PNG'))
      element.src = url
    })
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) throw new Error('Canvas 2D no disponible para el DEM')
    context.drawImage(image, 0, 0)
    const pixels = context.getImageData(
      0,
      0,
      image.naturalWidth,
      image.naturalHeight,
    )
    return {
      data: pixels.data,
      width: pixels.width,
      height: pixels.height,
    }
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Convierte píxeles RGB Terrarium a elevaciones en metros. */
export function decodeTerrariumRgba(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
): Float32Array {
  const elevations = new Float32Array(width * height)
  for (let index = 0; index < width * height; index += 1) {
    const offset = index * 4
    const r = rgba[offset] ?? 0
    const g = rgba[offset + 1] ?? 0
    const b = rgba[offset + 2] ?? 0
    // Igual que el protocolo de terreno de Nortia: la batimetría negativa
    // extrema de Terrarium se sanea a nivel del mar para evitar acantilados.
    elevations[index] = Math.max(0, r * 256 + g + b / 256 - 32768)
  }
  return elevations
}

/** Muestrea una malla geográfica con interpolación bilineal. */
export function sampleTerrainElevation(
  terrain: TerrainData,
  lng: number,
  lat: number,
): number {
  const { bounds, width, height, elevations } = terrain
  if (width <= 0 || height <= 0 || elevations.length === 0) return 0
  const spanLng = bounds.maxLng - bounds.minLng
  const spanLat = bounds.maxLat - bounds.minLat
  const u =
    spanLng > 0
      ? Math.max(0, Math.min(1, (lng - bounds.minLng) / spanLng))
      : 0
  // La fila 0 es el norte (maxLat).
  const v =
    spanLat > 0
      ? Math.max(0, Math.min(1, (bounds.maxLat - lat) / spanLat))
      : 0
  const x = u * Math.max(0, width - 1)
  const y = v * Math.max(0, height - 1)
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const x1 = Math.min(width - 1, x0 + 1)
  const y1 = Math.min(height - 1, y0 + 1)
  const fx = x - x0
  const fy = y - y0
  const topLeft = elevations[y0 * width + x0] ?? 0
  const topRight = elevations[y0 * width + x1] ?? topLeft
  const bottomLeft = elevations[y1 * width + x0] ?? topLeft
  const bottomRight = elevations[y1 * width + x1] ?? topRight
  const top = topLeft + (topRight - topLeft) * fx
  const bottom = bottomLeft + (bottomRight - bottomLeft) * fx
  return top + (bottom - top) * fy
}

function slidingExtreme(
  values: Float32Array,
  cols: number,
  rows: number,
  radius: number,
  mode: 'min' | 'max',
): Float32Array {
  const offsets: Array<[number, number]> = []
  for (let dy = -radius; dy <= radius; dy += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) {
      if (dx * dx + dy * dy <= radius * radius) offsets.push([dx, dy])
    }
  }
  const result = new Float32Array(cols * rows)
  const pick = (a: number, b: number) =>
    mode === 'min' ? Math.min(a, b) : Math.max(a, b)
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      let best = values[row * cols + col] ?? 0
      for (const [dx, dy] of offsets) {
        const sampleCol = Math.max(0, Math.min(cols - 1, col + dx))
        const sampleRow = Math.max(0, Math.min(rows - 1, row + dy))
        best = pick(best, values[sampleRow * cols + sampleCol] ?? best)
      }
      result[row * cols + col] = best
    }
  }
  return result
}

/**
 * Elimina picos aislados o conos estrechos del terreno (típicos de ruido DEM)
 * sin aplastar laderas, valles ni colinas anchas. Usa una apertura morfológica
 * (erosión + dilatación con disco) como base local y recorta solo el exceso
 * positivo.
 */
export function softenTerrainPeaks(
  heights: Float32Array,
  cols: number,
  rows: number,
  stepMeters: number,
  maxExcess = 1.2,
): Float32Array {
  if (cols < 3 || rows < 3 || heights.length !== cols * rows) {
    return heights.slice()
  }
  // Radio de ~30 m: borra conos de varias celdas del DEM sin tocar colinas.
  const radius = Math.min(
    7,
    Math.max(3, Math.round(30 / Math.max(1, stepMeters))),
  )
  const eroded = slidingExtreme(heights, cols, rows, radius, 'min')
  const opened = slidingExtreme(eroded, cols, rows, radius, 'max')
  const result = new Float32Array(heights.length)
  for (let index = 0; index < heights.length; index += 1) {
    const height = heights[index] ?? 0
    // Solo recortamos picos hacia arriba; valles, ríos y laderas se respetan.
    result[index] = Math.min(height, (opened[index] ?? height) + maxExcess)
  }
  return result
}

export function createFlatTerrain(
  bounds: LngLatBounds = { minLng: 0, maxLng: 0, minLat: 0, maxLat: 0 },
): TerrainData {
  return {
    bounds,
    width: 2,
    height: 2,
    elevations: new Float32Array(4),
    zoom: 0,
    source: 'flat',
  }
}

/**
 * Construye una malla de elevación sintética o derivada de un sampler.
 * El sampler recibe la fila/columna normalizadas (0..1) y devuelve metros.
 */
export function buildTerrainGrid(options: {
  bounds: LngLatBounds
  cols: number
  rows: number
  zoom?: number
  source?: TerrainData['source']
  sampler: (u: number, v: number, lng: number, lat: number) => number
}): TerrainData {
  const cols = Math.max(2, Math.round(options.cols))
  const rows = Math.max(2, Math.round(options.rows))
  const { bounds } = options
  const elevations = new Float32Array(cols * rows)
  for (let row = 0; row < rows; row += 1) {
    const v = rows > 1 ? row / (rows - 1) : 0
    const lat = bounds.maxLat - (bounds.maxLat - bounds.minLat) * v
    for (let col = 0; col < cols; col += 1) {
      const u = cols > 1 ? col / (cols - 1) : 0
      const lng = bounds.minLng + (bounds.maxLng - bounds.minLng) * u
      elevations[row * cols + col] = options.sampler(u, v, lng, lat)
    }
  }
  return {
    bounds,
    width: cols,
    height: rows,
    elevations,
    zoom: options.zoom ?? 0,
    source: options.source ?? 'synthetic',
    tilesLoaded: 0,
  }
}

/**
 * Descarga y une las teselas Terrarium necesarias para la maniobra.
 * El resultado se inyecta en la escena; si falla, el llamador puede usar
 * createFlatTerrain() y mantener el render en modo plano.
 */
export async function fetchManeuverTerrain(
  geometry: ManeuverSceneGeometry,
  options: {
    zoom?: number
    marginMeters?: number
    tileTemplate?: string
    fetcher?: TileFetcher
    decoder?: TerrainTileDecoder
    signal?: AbortSignal
  } = {},
): Promise<TerrainData> {
  const zoom = options.zoom ?? TERRAIN_TILE_ZOOM
  const template = options.tileTemplate ?? TERRARIUM_TILE_TEMPLATE
  const fetcher = options.fetcher ?? defaultFetcher
  const decoder = options.decoder ?? decodePngRgba
  const bounds = routeBoundsMeters(geometry, options.marginMeters ?? 170)
  const tilesPerSide = 2 ** zoom
  const minX = Math.max(
    0,
    Math.min(tilesPerSide - 1, lonToTile(bounds.minLng, zoom)),
  )
  const maxX = Math.max(
    0,
    Math.min(tilesPerSide - 1, lonToTile(bounds.maxLng, zoom)),
  )
  const minY = Math.max(
    0,
    Math.min(tilesPerSide - 1, latToTile(bounds.maxLat, zoom)),
  )
  const maxY = Math.max(
    0,
    Math.min(tilesPerSide - 1, latToTile(bounds.minLat, zoom)),
  )
  const tilesX = maxX - minX + 1
  const tilesY = maxY - minY + 1
  if (tilesX * tilesY > 9) {
    throw new Error('La ventana de terreno excede 9 teselas DEM')
  }

  const width = tilesX * TILE_SIZE
  const height = tilesY * TILE_SIZE
  const elevations = new Float32Array(width * height)
  elevations.fill(Number.NaN)
  let tilesLoaded = 0

  const tasks: Array<Promise<void>> = []
  for (let tileY = minY; tileY <= maxY; tileY += 1) {
    for (let tileX = minX; tileX <= maxX; tileX += 1) {
      const url = template
        .replace('{z}', String(zoom))
        .replace('{x}', String(tileX))
        .replace('{y}', String(tileY))
      tasks.push(
        (async () => {
          const buffer = await fetcher(url, options.signal)
          const decoded = await decoder(buffer)
          const tileElevation = decodeTerrariumRgba(
            decoded.data,
            decoded.width,
            decoded.height,
          )
          const originX = (tileX - minX) * TILE_SIZE
          const originY = (tileY - minY) * TILE_SIZE
          const copyWidth = Math.min(TILE_SIZE, width - originX)
          const copyHeight = Math.min(TILE_SIZE, height - originY)
          for (let row = 0; row < copyHeight; row += 1) {
            for (let col = 0; col < copyWidth; col += 1) {
              const srcX = Math.min(
                decoded.width - 1,
                Math.floor((col / copyWidth) * decoded.width),
              )
              const srcY = Math.min(
                decoded.height - 1,
                Math.floor((row / copyHeight) * decoded.height),
              )
              elevations[(originY + row) * width + originX + col] =
                tileElevation[srcY * decoded.width + srcX] ?? 0
            }
          }
          tilesLoaded += 1
        })(),
      )
    }
  }

  const settled = await Promise.allSettled(tasks)
  if (tilesLoaded === 0) {
    const failure = settled.find((item) => item.status === 'rejected')
    throw failure && failure.status === 'rejected' && failure.reason instanceof Error
      ? failure.reason
      : new Error('No se pudo descargar ninguna tesela de elevación')
  }

  // Rellena huecos (teselas que fallaron) con el promedio de lo disponible.
  let sum = 0
  let count = 0
  for (const value of elevations) {
    if (Number.isFinite(value)) {
      sum += value
      count += 1
    }
  }
  const fallback = count > 0 ? sum / count : 0
  for (let index = 0; index < elevations.length; index += 1) {
    if (!Number.isFinite(elevations[index])) elevations[index] = fallback
  }

  return {
    bounds: {
      minLng: tileLng(minX, zoom),
      maxLng: tileLng(maxX + 1, zoom),
      minLat: tileLat(maxY + 1, zoom),
      maxLat: tileLat(minY, zoom),
    },
    width,
    height,
    elevations,
    zoom,
    source: 'terrarium',
    tilesLoaded,
  }
}
