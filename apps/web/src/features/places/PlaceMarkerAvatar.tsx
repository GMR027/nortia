import { getPOIIcon } from '../pois/icons'
import type { POICategory } from '../pois/types'
import { useMarkerImageDisplayUrl } from './markerCategories'

type PlaceMarkerAvatarProps = {
  category: POICategory
  size?: number
  className?: string
}

/**
 * Muestra la imagen personalizada del marcador o, si no tiene, su icono.
 */
export function PlaceMarkerAvatar({
  category,
  size = 32,
  className = '',
}: PlaceMarkerAvatarProps) {
  const imageUrl = useMarkerImageDisplayUrl(category.image_path)
  const Icon = getPOIIcon(category.icon)

  if (imageUrl) {
    return (
      <img
        src={imageUrl}
        alt=""
        width={size}
        height={size}
        className={`shrink-0 rounded-full border border-mercedes-accent bg-map-primary object-cover ${className}`}
        style={{ width: size, height: size }}
      />
    )
  }

  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-full border border-mercedes-accent bg-map-primary text-mercedes-accent ${className}`}
      style={{ width: size, height: size }}
    >
      <Icon size={Math.round(size * 0.56)} strokeWidth={2.2} />
    </span>
  )
}
