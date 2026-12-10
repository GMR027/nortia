import imageCompression from 'browser-image-compression'
import { supabase } from '../../lib/supabase'
import { isNetworkError, PlaceError } from './errors'
import {
  MAX_PHOTO_BYTES,
  MAX_PHOTO_DIMENSION,
  type PendingPhoto,
  type PlacePhoto,
} from './types'

const BUCKET = 'place-photos'
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp']

/**
 * Reduce la foto en el navegador antes de subirla.
 * En simple: la hace más liviana sin que se vea mal.
 */
export async function compressPlacePhoto(file: File): Promise<File> {
  if (!ALLOWED_TYPES.includes(file.type)) {
    throw new PlaceError('photoType')
  }

  if (file.size > 20 * 1024 * 1024) {
    throw new PlaceError('photoTooLarge')
  }

  try {
    const compressed = await imageCompression(file, {
      maxWidthOrHeight: MAX_PHOTO_DIMENSION,
      initialQuality: 0.8,
      maxSizeMB: MAX_PHOTO_BYTES / (1024 * 1024),
      useWebWorker: true,
      fileType: 'image/jpeg',
    })

    const output = new File(
      [compressed],
      `${file.name.replace(/\.[^.]+$/, '') || 'foto'}.jpg`,
      { type: 'image/jpeg' },
    )

    if (output.size > MAX_PHOTO_BYTES) {
      throw new PlaceError('photoTooLarge')
    }

    return output
  } catch (error) {
    if (error instanceof PlaceError) throw error
    throw new PlaceError('photoError')
  }
}

export function photoObjectPath(
  userId: string,
  placeId: string,
  photoId: string,
): string {
  return `${userId}/${placeId}/${photoId}.jpg`
}

async function findByPath(path: string): Promise<PlacePhoto | null> {
  const { data, error } = await supabase
    .from('photos')
    .select('*')
    .eq('bucket_name', BUCKET)
    .eq('object_path', path)
    .maybeSingle()

  if (error && !isNetworkError(error)) return null
  return (data as PlacePhoto | null) ?? null
}

/**
 * Sube una foto y registra la fila con estado pendiente.
 * Es idempotente: si la ruta ya existe, no crea otra fila.
 */
export async function uploadPlacePhoto(
  userId: string,
  placeId: string,
  photo: PendingPhoto,
): Promise<PlacePhoto> {
  const path = photoObjectPath(userId, placeId, photo.id)
  const existing = await findByPath(path)
  if (existing) return existing

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(path, photo.blob, {
      contentType: photo.mimeType,
      upsert: true,
    })

  if (uploadError) {
    if (isNetworkError(uploadError)) throw uploadError
    throw new PlaceError('photoUploadError')
  }

  const { data, error } = await supabase
    .from('photos')
    .insert({
      user_id: userId,
      place_id: placeId,
      bucket_name: BUCKET,
      object_path: path,
      mime_type: photo.mimeType,
      size_bytes: photo.sizeBytes,
      status: 'pending',
      visibility: 'private',
    })
    .select('*')
    .single()

  if (error) {
    if (error.code === '23505') {
      const repeated = await findByPath(path)
      if (repeated) return repeated
    }
    if (isNetworkError(error)) throw error
    throw new PlaceError('photoUploadError')
  }

  return data as PlacePhoto
}

export type UploadPhotosResult = {
  uploaded: string[]
  failed: PendingPhoto[]
}

/**
 * Sube las fotos en orden y devuelve las que quedaron pendientes.
 * Si se corta la red, guardamos el resto para reintentarlo después.
 */
export async function uploadPlacePhotos(
  userId: string,
  placeId: string,
  photos: PendingPhoto[],
  onProgress?: (done: number, total: number) => void,
): Promise<UploadPhotosResult> {
  const uploaded: string[] = []
  const failed: PendingPhoto[] = []

  for (let index = 0; index < photos.length; index += 1) {
    const photo = photos[index]
    try {
      await uploadPlacePhoto(userId, placeId, photo)
      uploaded.push(photo.id)
      onProgress?.(index + 1, photos.length)
    } catch (error) {
      failed.push(...photos.slice(index))
      if (isNetworkError(error)) break
    }
  }

  return { uploaded, failed }
}

export async function createSignedPhotoUrls(
  paths: string[],
): Promise<Record<string, string>> {
  if (!paths.length) return {}

  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(paths, 60 * 60)

  if (error) {
    if (isNetworkError(error)) throw error
    throw new PlaceError('photoLoadError')
  }

  return Object.fromEntries(
    (data ?? [])
      .filter((item) => item.signedUrl)
      .map((item) => [item.path, item.signedUrl as string]),
  )
}

export async function removePhotoObjects(paths: string[]): Promise<void> {
  if (!paths.length) return

  const { error } = await supabase.storage.from(BUCKET).remove(paths)
  if (error) {
    if (isNetworkError(error)) throw error
    throw new PlaceError('deleteError')
  }
}
