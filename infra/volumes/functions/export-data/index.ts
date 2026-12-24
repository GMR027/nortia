import { zipSync, strToU8 } from 'fflate'
import {
  authenticatedUser,
  handleOptions,
  json,
  serviceClient,
} from '../_shared/http.ts'

type PhotoRow = {
  id: string
  bucket_name: string
  object_path: string
  mime_type: string
  size_bytes: number
  caption?: string | null
}

type ExportPayload = {
  profile?: { avatar_url?: string | null } | null
  photos?: PhotoRow[]
  place_markers?: Array<{ id: string; image_path?: string | null }>
}

function fileExtension(mime: string): string {
  if (mime === 'image/png') return 'png'
  if (mime === 'image/webp') return 'webp'
  return 'jpg'
}

function avatarObjectPath(avatarUrl: string | null | undefined): string | null {
  if (!avatarUrl) return null
  const marker = '/object/public/avatars/'
  const index = avatarUrl.indexOf(marker)
  if (index === -1) return null
  return decodeURIComponent(avatarUrl.slice(index + marker.length).split('?')[0])
}

function readme(
  photoCount: number,
  missingCount: number,
  markerImageCount: number,
): string {
  return [
    'Nortia · exportación de datos',
    '',
    'Este ZIP contiene tu información personal:',
    '- datos.json: perfil, ajustes, lugares, marcadores personales, fotos, recorridos, conversaciones con soporte y aceptaciones legales.',
    '- fotos/: tus fotos de lugares, si las tienes.',
    '- marcadores/: las imágenes de tus marcadores personales, si las tienes.',
    '- avatar.jpg: tu foto de perfil, si la tienes.',
    '',
    `Fotos incluidas: ${photoCount}. Fotos no disponibles: ${missingCount}.`,
    `Imágenes de marcadores incluidas: ${markerImageCount}.`,
    'El enlace de descarga vence en 24 horas.',
    '',
    'Nortia · data export',
    '',
    'This ZIP contains your personal information. The download link expires in 24 hours.',
  ].join('\n')
}

Deno.serve(async (request: Request) => {
  const options = handleOptions(request)
  if (options) return options

  if (request.method !== 'POST') {
    return json({ error: 'method_not_allowed' }, 405)
  }

  const auth = await authenticatedUser(request)
  if (!auth.user) {
    return json({ error: auth.error ?? 'invalid_token' }, 401)
  }

  try {
    const service = serviceClient()
    const { data, error } = await service.rpc('export_user_data', {
      target_user: auth.user.id,
    })

    if (error || !data) {
      console.error('export_user_data failed', error)
      return json({ error: 'export_failed' }, 500)
    }

    const payload = data as ExportPayload
    const photos = Array.isArray(payload.photos) ? payload.photos : []
    const maxBytes = Number(Deno.env.get('EXPORT_MAX_BYTES') ?? '52428800')
    const declaredBytes = photos.reduce(
      (total, photo) => total + Number(photo.size_bytes ?? 0),
      0,
    )

    if (declaredBytes > maxBytes) {
      return json({ error: 'export_too_large' }, 413)
    }

    const files: Record<string, Uint8Array> = {}
    const missingPhotos: string[] = []
    let includedPhotos = 0

    for (const photo of photos) {
      const bucket = photo.bucket_name || 'place-photos'
      const { data: blob, error: downloadError } = await service.storage
        .from(bucket)
        .download(photo.object_path)

      if (downloadError || !blob) {
        missingPhotos.push(photo.id)
        continue
      }

      const extension = fileExtension(photo.mime_type)
      files[`fotos/${photo.id}.${extension}`] = new Uint8Array(
        await blob.arrayBuffer(),
      )
      includedPhotos += 1
    }

    const avatarPath = avatarObjectPath(payload.profile?.avatar_url)
    if (avatarPath) {
      const { data: avatar, error: avatarError } = await service.storage
        .from('avatars')
        .download(avatarPath)

      if (!avatarError && avatar) {
        files['avatar.jpg'] = new Uint8Array(await avatar.arrayBuffer())
      }
    }

    const placeMarkers = Array.isArray(payload.place_markers)
      ? payload.place_markers
      : []
    let includedMarkerImages = 0

    for (const marker of placeMarkers) {
      if (!marker.image_path) continue
      const { data: markerBlob, error: markerError } = await service.storage
        .from('markers')
        .download(marker.image_path)

      if (markerError || !markerBlob) continue

      files[`marcadores/${marker.id}.png`] = new Uint8Array(
        await markerBlob.arrayBuffer(),
      )
      includedMarkerImages += 1
    }

    files['LEEME.txt'] = strToU8(
      readme(includedPhotos, missingPhotos.length, includedMarkerImages),
    )
    files['datos.json'] = strToU8(JSON.stringify(data, null, 2))

    const zipped = zipSync(files, { level: 6 })

    if (zipped.byteLength > maxBytes) {
      return json({ error: 'export_too_large' }, 413)
    }

    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    const objectPath = `${auth.user.id}/nortia-datos-${stamp}.zip`
    const blob = new Blob([zipped], { type: 'application/zip' })

    const { error: uploadError } = await service.storage
      .from('user-exports')
      .upload(objectPath, blob, {
        contentType: 'application/zip',
        upsert: false,
      })

    if (uploadError) {
      console.error('export upload failed', uploadError)
      return json({ error: 'export_failed' }, 500)
    }

    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000)
    const { data: signed, error: signError } = await service.storage
      .from('user-exports')
      .createSignedUrl(objectPath, 24 * 60 * 60)

    if (signError || !signed?.signedUrl) {
      await service.storage.from('user-exports').remove([objectPath])
      console.error('export signed url failed', signError)
      return json({ error: 'export_failed' }, 500)
    }

    // La URL se firma dentro de Docker; el navegador necesita la dirección pública.
    const internalUrl = new URL(signed.signedUrl)
    const publicBase = Deno.env.get('SUPABASE_PUBLIC_URL') ?? internalUrl.origin
    const publicUrl = `${publicBase.replace(/\/$/, '')}${internalUrl.pathname}${internalUrl.search}`

    const { error: insertError } = await service.from('data_exports').insert({
      user_id: auth.user.id,
      status: 'ready',
      format: 'zip',
      bucket_name: 'user-exports',
      object_path: objectPath,
      size_bytes: zipped.byteLength,
      completed_at: new Date().toISOString(),
      expires_at: expiresAt.toISOString(),
    })

    if (insertError) {
      await service.storage.from('user-exports').remove([objectPath])
      console.error('export history insert failed', insertError)
      return json({ error: 'export_failed' }, 500)
    }

    return json({
      url: publicUrl,
      path: objectPath,
      sizeBytes: zipped.byteLength,
      expiresAt: expiresAt.toISOString(),
      photos: includedPhotos,
      missingPhotos: missingPhotos.length,
    })
  } catch (error) {
    console.error('export-data failed', error)
    return json({ error: 'export_failed' }, 500)
  }
})
