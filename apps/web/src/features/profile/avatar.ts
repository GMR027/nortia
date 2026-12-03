const MAX_INPUT_BYTES = 10 * 1024 * 1024
const OUTPUT_SIZE = 400
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

/**
 * Recorta la foto al centro y la guarda como JPEG de 400 × 400.
 * En simple: evita subir fotos enormes y deja siempre el mismo tamaño.
 */
export async function resizeAvatar(file: File): Promise<Blob> {
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new Error('avatarType')
  }

  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('avatarTooLarge')
  }

  let bitmap: ImageBitmap

  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error('avatarError')
  }

  try {
    const side = Math.min(bitmap.width, bitmap.height)
    const sourceX = (bitmap.width - side) / 2
    const sourceY = (bitmap.height - side) / 2
    const canvas = document.createElement('canvas')
    canvas.width = OUTPUT_SIZE
    canvas.height = OUTPUT_SIZE

    const context = canvas.getContext('2d')
    if (!context) throw new Error('avatarError')

    context.drawImage(
      bitmap,
      sourceX,
      sourceY,
      side,
      side,
      0,
      0,
      OUTPUT_SIZE,
      OUTPUT_SIZE,
    )

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, 'image/jpeg', 0.86)
    })

    if (!blob) throw new Error('avatarError')
    return blob
  } finally {
    bitmap.close()
  }
}
