import {
  MARKER_MAX_BYTES,
  MARKER_MAX_DIMENSION,
  MARKER_MIN_DIMENSION,
  MARKER_TARGET_SIZE,
  markerIsImageAllowed,
} from './types'

export type MarkerImageErrorCode =
  | 'markerType'
  | 'markerTooLarge'
  | 'markerDimensions'
  | 'markerEmpty'
  | 'markerDecode'
  | 'markerEncode'
  | 'markerUploadError'

export class MarkerImageError extends Error {
  code: MarkerImageErrorCode

  constructor(code: MarkerImageErrorCode) {
    super(code)
    this.name = 'MarkerImageError'
    this.code = code
  }
}

export type PreparedMarkerImage = {
  blob: Blob
  width: number
  height: number
  sourceWidth: number
  sourceHeight: number
  hasAlpha: boolean
  fileName: string
}

export type AlphaInspection = {
  hasAlpha: boolean
  hasVisible: boolean
}

export function validateMarkerFile(file: {
  type: string
  size: number
}): MarkerImageErrorCode | null {
  if (!markerIsImageAllowed(file.type)) return 'markerType'
  if (file.size > MARKER_MAX_BYTES) return 'markerTooLarge'
  return null
}

export function validateMarkerDimensions(
  width: number,
  height: number,
): MarkerImageErrorCode | null {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width < MARKER_MIN_DIMENSION ||
    height < MARKER_MIN_DIMENSION ||
    width > MARKER_MAX_DIMENSION ||
    height > MARKER_MAX_DIMENSION
  ) {
    return 'markerDimensions'
  }

  return null
}

/**
 * Mira el canal alfa de una imagen ya dibujada en canvas.
 * En simple: distingue si hay transparencia real o si todo es opaco.
 */
export function inspectAlpha(data: Uint8ClampedArray): AlphaInspection {
  let hasAlpha = false
  let hasVisible = false

  for (let index = 3; index < data.length; index += 4) {
    const alpha = data[index]
    if (alpha < 250) hasAlpha = true
    if (alpha > 0) hasVisible = true
    if (hasAlpha && hasVisible) break
  }

  return { hasAlpha, hasVisible }
}

/** Calcula el rectángulo centrado para meter la imagen en un cuadrado. */
export function markerDrawRect(
  width: number,
  height: number,
  target = MARKER_TARGET_SIZE,
): { x: number; y: number; width: number; height: number } {
  const scale = Math.min(target / width, target / height)
  const drawWidth = width * scale
  const drawHeight = height * scale

  return {
    x: (target - drawWidth) / 2,
    y: (target - drawHeight) / 2,
    width: drawWidth,
    height: drawHeight,
  }
}

type DecodedImage = {
  source: CanvasImageSource
  width: number
  height: number
  close: () => void
}

async function decodeImage(file: File): Promise<DecodedImage> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file)
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      close: () => bitmap.close(),
    }
  }

  const url = URL.createObjectURL(file)
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new Image()
    element.onload = () => resolve(element)
    element.onerror = () => reject(new Error('marker_decode'))
    element.src = url
  }).catch((error) => {
    URL.revokeObjectURL(url)
    throw error
  })

  return {
    source: image,
    width: image.naturalWidth,
    height: image.naturalHeight,
    close: () => URL.revokeObjectURL(url),
  }
}

function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob)
      } else {
        reject(new MarkerImageError('markerEncode'))
      }
    }, 'image/png')
  })
}

/**
 * Valida, detecta alfa y comprime a un PNG cuadrado de 256 × 256.
 * La imagen se centra y conserva su proporción sobre fondo transparente.
 */
export async function prepareMarkerImage(
  file: File,
): Promise<PreparedMarkerImage> {
  const fileError = validateMarkerFile(file)
  if (fileError) throw new MarkerImageError(fileError)

  let decoded: DecodedImage

  try {
    decoded = await decodeImage(file)
  } catch {
    throw new MarkerImageError('markerDecode')
  }

  try {
    const dimensionError = validateMarkerDimensions(
      decoded.width,
      decoded.height,
    )
    if (dimensionError) throw new MarkerImageError(dimensionError)

    const canvas = document.createElement('canvas')
    canvas.width = MARKER_TARGET_SIZE
    canvas.height = MARKER_TARGET_SIZE
    const context = canvas.getContext('2d')

    if (!context) throw new MarkerImageError('markerEncode')

    context.clearRect(0, 0, MARKER_TARGET_SIZE, MARKER_TARGET_SIZE)
    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = 'high'

    const rect = markerDrawRect(decoded.width, decoded.height)
    context.drawImage(
      decoded.source,
      rect.x,
      rect.y,
      rect.width,
      rect.height,
    )

    const alpha = inspectAlpha(
      context.getImageData(0, 0, MARKER_TARGET_SIZE, MARKER_TARGET_SIZE).data,
    )

    if (!alpha.hasVisible) throw new MarkerImageError('markerEmpty')

    const blob = await canvasToPng(canvas)

    return {
      blob,
      width: MARKER_TARGET_SIZE,
      height: MARKER_TARGET_SIZE,
      sourceWidth: decoded.width,
      sourceHeight: decoded.height,
      hasAlpha: alpha.hasAlpha,
      fileName: file.name,
    }
  } finally {
    decoded.close()
  }
}
