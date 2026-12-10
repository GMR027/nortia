import { useEffect, useState } from 'react'
import type { PendingPhoto } from './types'

export function BlobPhoto({
  photo,
  alt,
  className,
}: {
  photo: PendingPhoto
  alt: string
  className?: string
}) {
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    const next = URL.createObjectURL(photo.blob)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [photo.blob])

  if (!url) {
    return <div className={`animate-pulse bg-map-surface ${className ?? ''}`} />
  }

  return <img src={url} alt={alt} className={className} />
}
