import { useEffect, useState } from 'react'
import { cachePlacePhotoBlob, readPlacePhotoBlob } from './photoCache'

type CachedPhotoImageProps = {
  path: string
  url?: string
  alt: string
  className?: string
  loading?: 'eager' | 'lazy'
}

/**
 * Muestra la foto desde la URL firmada y guarda una copia local. Si no hay
 * red, usa el blob cacheado para que el lugar siga viéndose completo.
 */
export function CachedPhotoImage({
  path,
  url,
  alt,
  className,
  loading = 'lazy',
}: CachedPhotoImageProps) {
  const [src, setSrc] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    let objectUrl: string | null = null

    const applyBlob = (blob: Blob) => {
      objectUrl = URL.createObjectURL(blob)
      if (active) setSrc(objectUrl)
    }

    void (async () => {
      const cached = await readPlacePhotoBlob(path)
      if (!active) return

      if (cached) {
        applyBlob(cached)
        return
      }

      if (url) setSrc(url)
      if (!url) return

      const downloaded = await cachePlacePhotoBlob(path, url)
      if (!active || !downloaded) return

      if (objectUrl) URL.revokeObjectURL(objectUrl)
      applyBlob(downloaded)
    })()

    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [path, url])

  if (!src) {
    return <div className={`animate-pulse bg-map-surface ${className ?? ''}`} />
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      className={className}
    />
  )
}
