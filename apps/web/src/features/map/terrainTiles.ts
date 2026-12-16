import { addProtocol } from 'maplibre-gl'
import { decodePngToRgba, encodeRgbaToPng } from '../../lib/png'

/**
 * Las teselas Terrarium de AWS traen batimetría negativa extrema en algunas
 * celdas de mar (miles de metros bajo el nivel del mar). Con terreno 3D eso se
 * convierte en acantilados gigantes sobre el agua. Las saneamos a nivel 0.
 */
export const TERRARIUM_PROTOCOL = 'nortia-dem'
export const TERRARIUM_TILE_TEMPLATE =
  'nortia-dem://terrarium/{z}/{x}/{y}.png'

const TERRARIUM_TILE_URL =
  'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
const SEA_LEVEL_ENCODED = 32768
const TILE_PATTERN = /terrarium\/(\d+)\/(\d+)\/(\d+)\.png/

export type TerrariumTileCoords = { z: number; x: number; y: number }

export function terrariumTileFromUrl(url: string): TerrariumTileCoords | null {
  const match = TILE_PATTERN.exec(url)
  if (!match) return null

  return {
    z: Number(match[1]),
    x: Number(match[2]),
    y: Number(match[3]),
  }
}

const SPIKE_THRESHOLD_METERS = 8

function decodePixelElevation(
  pixels: Uint8ClampedArray,
  pixelIndex: number,
): number {
  const offset = pixelIndex * 4
  return (
    (pixels[offset] ?? 0) * 256 +
    (pixels[offset + 1] ?? 0) +
    (pixels[offset + 2] ?? 0) / 256 -
    SEA_LEVEL_ENCODED
  )
}

function encodePixelElevation(
  pixels: Uint8ClampedArray,
  pixelIndex: number,
  elevation: number,
): void {
  const offset = pixelIndex * 4
  const encoded = Math.max(
    0,
    Math.min(0xffffff, Math.round((elevation + SEA_LEVEL_ENCODED) * 256)),
  )
  pixels[offset] = (encoded >> 16) & 0xff
  pixels[offset + 1] = (encoded >> 8) & 0xff
  pixels[offset + 2] = encoded & 0xff
}

function medianOfNine(window: Float32Array): number {
  // Inserción sobre 9 valores; evita ordenar fuera de la pila.
  for (let index = 1; index < 9; index += 1) {
    const value = window[index] ?? 0
    let cursor = index - 1
    while (cursor >= 0 && (window[cursor] ?? 0) > value) {
      window[cursor + 1] = window[cursor] ?? 0
      cursor -= 1
    }
    window[cursor + 1] = value
  }
  return window[4] ?? 0
}

/**
 * Recorta picos positivos aislados o conos pequeños (ruido DEM) comparando
 * cada píxel con la mediana de sus 8 vecinos. Dos pasadas eliminan también
 * grupos de 2×2 o 3×3 píxeles. Solo actúa si la mediana es tierra firme.
 */
function despikeTerrariumPixels(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
): boolean {
  const count = width * height
  if (width < 3 || height < 3 || pixels.length < count * 4) return false
  const elevations = new Float32Array(count)
  for (let index = 0; index < count; index += 1) {
    elevations[index] = Math.max(0, decodePixelElevation(pixels, index))
  }
  const window = new Float32Array(9)
  let changed = false
  for (let pass = 0; pass < 2; pass += 1) {
    const source = elevations.slice()
    for (let row = 0; row < height; row += 1) {
      for (let col = 0; col < width; col += 1) {
        let cursor = 0
        for (let dy = -1; dy <= 1; dy += 1) {
          const sampleRow = Math.max(0, Math.min(height - 1, row + dy))
          for (let dx = -1; dx <= 1; dx += 1) {
            const sampleCol = Math.max(0, Math.min(width - 1, col + dx))
            window[cursor] = source[sampleRow * width + sampleCol] ?? 0
            cursor += 1
          }
        }
        const median = medianOfNine(window)
        const index = row * width + col
        const current = source[index] ?? 0
        // En la costa la mediana puede ser mar (0 m); no tocamos esos bordes.
        if (median > 1.5 && current > median + SPIKE_THRESHOLD_METERS) {
          elevations[index] = median
          changed = true
        }
      }
    }
  }
  if (changed) {
    for (let index = 0; index < count; index += 1) {
      encodePixelElevation(pixels, index, elevations[index] ?? 0)
    }
  }
  return changed
}

/**
 * Recorre los píxeles RGBA codificados en Terrarium: pone a nivel del mar
 * cualquier elevación negativa y recorta picos anómalos si se pasan las
 * dimensiones de la tesela. Devuelve true si hubo cambios.
 */
export function sanitizeTerrariumPixels(
  pixels: Uint8ClampedArray,
  width?: number,
  height?: number,
): boolean {
  let changed = false

  for (let index = 0; index < pixels.length; index += 4) {
    const encoded =
      pixels[index] * 256 + pixels[index + 1] + pixels[index + 2] / 256
    if (encoded < SEA_LEVEL_ENCODED) {
      // 128 * 256 + 0 + 0/256 - 32768 = 0 m
      pixels[index] = 128
      pixels[index + 1] = 0
      pixels[index + 2] = 0
      pixels[index + 3] = 255
      changed = true
    }
  }

  if (
    width !== undefined &&
    height !== undefined &&
    despikeTerrariumPixels(pixels, width, height)
  ) {
    changed = true
  }

  return changed
}

/**
 * Decodifica una tesela PNG Terrarium, corrige las elevaciones negativas y la
 * devuelve como ImageBitmap (o el buffer original si no hay canvas disponible).
 */
export async function sanitizeTerrariumDemTile(
  buffer: ArrayBuffer,
): Promise<ArrayBuffer | ImageBitmap> {
  // Ruta principal sin canvas: decodifica y recodifica el PNG en memoria para
  // no alterar los bytes RGB (Terrarium es muy sensible a un solo bit).
  const decoded = await decodePngToRgba(buffer)
  if (decoded) {
    const changed = sanitizeTerrariumPixels(
      decoded.data,
      decoded.width,
      decoded.height,
    )
    if (!changed) return buffer
    const encoded = await encodeRgbaToPng(
      decoded.data,
      decoded.width,
      decoded.height,
    )
    if (encoded) return encoded
  }

  if (typeof createImageBitmap !== 'function') return buffer

  let bitmap: ImageBitmap | null = null

  try {
    bitmap = await createImageBitmap(new Blob([buffer], { type: 'image/png' }), {
      colorSpaceConversion: 'none',
    })
    const { width, height } = bitmap

    let canvas: OffscreenCanvas | HTMLCanvasElement
    if (typeof OffscreenCanvas !== 'undefined') {
      canvas = new OffscreenCanvas(width, height)
    } else {
      const element = document.createElement('canvas')
      element.width = width
      element.height = height
      canvas = element
    }

    const context = canvas.getContext('2d', {
      willReadFrequently: true,
      colorSpace: 'srgb',
    }) as
      | CanvasRenderingContext2D
      | OffscreenCanvasRenderingContext2D
      | null
    if (!context) return buffer

    context.drawImage(bitmap, 0, 0)
    const image = context.getImageData(0, 0, width, height)
    if (!sanitizeTerrariumPixels(image.data, width, height)) return buffer

    context.putImageData(image, 0, 0)
    try {
      const blob =
        'convertToBlob' in canvas
          ? await canvas.convertToBlob({ type: 'image/png' })
          : await new Promise<Blob | null>((resolve) =>
              canvas.toBlob((result) => resolve(result), 'image/png'),
            )
      if (blob) return await blob.arrayBuffer()
    } catch {
      // Sin compresión PNG disponible, devolvemos el bitmap del canvas.
    }
    return await createImageBitmap(canvas)
  } catch {
    return buffer
  } finally {
    bitmap?.close()
  }
}

let registered = false

/** Registra `nortia-dem://` para sanear el relieve antes de dárselo a MapLibre. */
export function registerTerrainProtocol(): void {
  if (registered) return
  registered = true

  addProtocol(TERRARIUM_PROTOCOL, async (params, abortController) => {
    const tile = terrariumTileFromUrl(params.url)
    if (!tile) {
      throw new Error(`Tesela de relieve no válida: ${params.url}`)
    }

    const response = await fetch(
      TERRARIUM_TILE_URL.replace('{z}', String(tile.z))
        .replace('{x}', String(tile.x))
        .replace('{y}', String(tile.y)),
      { signal: abortController.signal },
    )
    if (!response.ok) {
      throw new Error(`No se pudo cargar el relieve (${response.status})`)
    }

    const buffer = await response.arrayBuffer()
    return { data: await sanitizeTerrariumDemTile(buffer) }
  })
}
