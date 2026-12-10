import { Camera } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { PHOTO_STATUS_CLASS, PHOTO_STATUS_LABEL_KEY } from './photoStatus'
import type { PlacePhoto } from './types'

export type GalleryPhoto = {
  photo: PlacePhoto
  url?: string
}

export function PhotoGallery({
  photos,
  placeName,
  onOpen,
}: {
  photos: GalleryPhoto[]
  placeName: string
  onOpen: (index: number) => void
}) {
  const { t } = useTranslation('places')

  if (!photos.length) {
    return (
      <div className="grid place-items-center rounded-xl border border-dashed border-map-border bg-map-primary px-4 py-10 text-center">
        <Camera aria-hidden="true" size={28} className="text-map-muted" />
        <p className="mt-2 max-w-sm text-base leading-snug text-map-muted">
          {t('detail.noPhotos')}
        </p>
      </div>
    )
  }

  return (
    <div className="grid grid-cols-3 gap-2">
      {photos.map((item, index) => (
        <button
          key={item.photo.id}
          type="button"
          onClick={() => onOpen(index)}
          className="group relative aspect-square overflow-hidden rounded-lg border border-map-border bg-map-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {item.url ? (
            <img
              src={item.url}
              alt={t('detail.photoAlt', { name: placeName })}
              loading="lazy"
              className="h-full w-full object-cover transition-transform group-hover:scale-[1.03]"
            />
          ) : (
            <span className="grid h-full place-items-center text-map-muted">
              <Camera aria-hidden="true" size={22} />
            </span>
          )}
          <span
            className={`absolute left-1 top-1 rounded border px-1.5 py-0.5 text-xs font-semibold ${PHOTO_STATUS_CLASS[item.photo.status]}`}
          >
            {t(PHOTO_STATUS_LABEL_KEY[item.photo.status])}
          </span>
        </button>
      ))}
    </div>
  )
}
