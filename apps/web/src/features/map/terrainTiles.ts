import { addProtocol } from 'maplibre-gl'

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

/**
 * Recorre los píxeles RGBA codificados en Terrarium y pone a nivel del mar
 * cualquier elevación negativa. Devuelve true si hubo cambios.
 */
export function sanitizeTerrariumPixels(pixels: Uint8ClampedArray): boolean {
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

  return changed
}

/**
 * Decodifica una tesela PNG Terrarium, corrige las elevaciones negativas y la
 * devuelve como ImageBitmap (o el buffer original si no hay canvas disponible).
 */
export async function sanitizeTerrariumDemTile(
  buffer: ArrayBuffer,
): Promise<ArrayBuffer | ImageBitmap> {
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
    }) as
      | CanvasRenderingContext2D
      | OffscreenCanvasRenderingContext2D
      | null
    if (!context) return buffer

    context.drawImage(bitmap, 0, 0)
    const image = context.getImageData(0, 0, width, height)
    if (!sanitizeTerrariumPixels(image.data)) return buffer

    context.putImageData(image, 0, 0)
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
