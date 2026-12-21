import { useLocale } from '@nortia/shared/i18n'
import { categoryName } from '../pois/categories'
import type { POICategory } from '../pois/types'
import { PlaceMarkerAvatar } from './PlaceMarkerAvatar'

type PlaceCategoryBadgeProps = {
  category: POICategory
  className?: string
}

export function PlaceCategoryBadge({
  category,
  className = '',
}: PlaceCategoryBadgeProps) {
  const { locale } = useLocale()

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border border-map-border px-2 py-0.5 text-base text-map-muted ${className}`}
    >
      <PlaceMarkerAvatar category={category} size={20} />
      {categoryName(category, locale)}
    </span>
  )
}
