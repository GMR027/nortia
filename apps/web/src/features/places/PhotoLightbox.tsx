import { useEffect } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Flag,
  Trash2,
  X,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { PHOTO_STATUS_CLASS, PHOTO_STATUS_LABEL_KEY } from './photoStatus'
import type { GalleryPhoto } from './PhotoGallery'

type PhotoLightboxProps = {
  photos: GalleryPhoto[]
  index: number
  placeName: string
  onClose: () => void
  onPrevious: () => void
  onNext: () => void
  onDelete: () => void
  onReport: () => void
}

export function PhotoLightbox({
  photos,
  index,
  placeName,
  onClose,
  onPrevious,
  onNext,
  onDelete,
  onReport,
}: PhotoLightboxProps) {
  const { t } = useTranslation('places')
  const current = photos[index]

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
      if (event.key === 'ArrowLeft') onPrevious()
      if (event.key === 'ArrowRight') onNext()
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, onNext, onPrevious])

  if (!current) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('detail.photosTitle')}
      className="fixed inset-0 z-50 flex flex-col bg-map-ink/98 text-map-text"
    >
      <div className="flex items-center justify-between gap-3 p-4">
        <p className="text-base text-map-muted">
          {index + 1} / {photos.length}
        </p>
        <span
          className={`rounded border px-2 py-1 text-sm font-semibold ${PHOTO_STATUS_CLASS[current.photo.status]}`}
        >
          {t(PHOTO_STATUS_LABEL_KEY[current.photo.status])}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('detail.close')}
          title={t('detail.close')}
          className="grid size-12 place-items-center rounded-lg border border-map-border bg-map-elevated text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <X aria-hidden="true" size={22} />
        </button>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center px-4 pb-4">
        {photos.length > 1 ? (
          <button
            type="button"
            onClick={onPrevious}
            aria-label={t('detail.previous')}
            title={t('detail.previous')}
            className="absolute left-3 z-10 grid size-11 place-items-center rounded-full border border-map-border bg-map-elevated/90 text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <ChevronLeft aria-hidden="true" size={24} />
          </button>
        ) : null}

        {current.url ? (
          <img
            src={current.url}
            alt={t('detail.photoAlt', { name: placeName })}
            className="max-h-full max-w-full rounded-lg object-contain"
          />
        ) : (
          <div className="grid h-64 w-full place-items-center rounded-lg border border-map-border bg-map-elevated text-map-muted">
            {t('detail.noPhotos')}
          </div>
        )}

        {photos.length > 1 ? (
          <button
            type="button"
            onClick={onNext}
            aria-label={t('detail.next')}
            title={t('detail.next')}
            className="absolute right-3 z-10 grid size-11 place-items-center rounded-full border border-map-border bg-map-elevated/90 text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <ChevronRight aria-hidden="true" size={24} />
          </button>
        ) : null}
      </div>

      <div className="border-t border-map-border/70 bg-map-elevated/95 p-4">
        {current.photo.status === 'pending' ? (
          <p className="mb-2 text-base text-mercedes-accent">
            {t('detail.photoPrivate')}
          </p>
        ) : null}
        <div className="grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-map-border bg-map-primary px-4 text-base font-semibold text-map-text transition-colors hover:border-danger/60 hover:text-danger focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <Trash2 aria-hidden="true" size={19} />
            {t('detail.removePhoto')}
          </button>
          <button
            type="button"
            onClick={onReport}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-map-border bg-map-primary px-4 text-base font-semibold text-mercedes-accent transition-colors hover:border-mercedes-blue-gray focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <Flag aria-hidden="true" size={19} />
            {t('detail.report')}
          </button>
        </div>
      </div>
    </div>
  )
}
