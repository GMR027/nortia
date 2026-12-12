import { RotateCcw, Trash2, Upload } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { BlobPhoto } from './BlobPhoto'
import type { QueuedPhoto } from './photoQueue'

type QueuedPhotoGridProps = {
  photos: QueuedPhoto[]
  placeName: string
  onToggleLocal: (photoId: string, localOnly: boolean) => void
  onRemove: (photoId: string) => void
  onRetry: (photoId: string) => void
}

function statusLabel(
  photo: QueuedPhoto,
  t: (key: string) => string,
): string {
  if (photo.localOnly) return t('detail.photoLocalOnly')
  if (photo.status === 'failed') return t('detail.photoUploadFailed')
  if (photo.status === 'uploading') return t('detail.photoUploading')
  return t('detail.photoQueued')
}

export function QueuedPhotoGrid({
  photos,
  placeName,
  onToggleLocal,
  onRemove,
  onRetry,
}: QueuedPhotoGridProps) {
  const { t } = useTranslation('places')

  if (!photos.length) return null

  return (
    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
      {photos.map((photo) => (
        <article
          key={photo.id}
          className="overflow-hidden rounded-lg border border-map-border bg-map-primary"
        >
          <div className="relative aspect-square">
            <BlobPhoto
              photo={photo}
              alt={t('detail.photoAlt', { name: placeName })}
              className="h-full w-full object-cover"
            />
            <span
              className={`absolute left-1 top-1 rounded border px-1.5 py-0.5 text-xs font-semibold ${
                photo.localOnly
                  ? 'border-mercedes-accent/50 bg-map-primary-strong/90 text-mercedes-accent'
                  : photo.status === 'failed'
                    ? 'border-danger/50 bg-danger/15 text-danger'
                    : 'border-mercedes-accent/50 bg-map-primary-strong/90 text-mercedes-accent'
              }`}
            >
              {statusLabel(photo, t)}
            </span>
          </div>

          <div className="grid gap-1 p-2">
            <button
              type="button"
              onClick={() => onToggleLocal(photo.id, !photo.localOnly)}
              className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md px-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                photo.localOnly
                  ? 'bg-mercedes-accent text-accent-contrast'
                  : 'border border-map-border bg-map-primary-strong text-map-text'
              }`}
            >
              {photo.localOnly ? (
                <Upload aria-hidden="true" size={16} />
              ) : (
                <span aria-hidden="true">📱</span>
              )}
              {photo.localOnly
                ? t('detail.photoSync')
                : t('detail.photoLocalOnly')}
            </button>

            <div className="grid grid-cols-2 gap-1">
              {!photo.localOnly && photo.status === 'failed' ? (
                <button
                  type="button"
                  onClick={() => onRetry(photo.id)}
                  className="inline-flex min-h-11 items-center justify-center gap-1 rounded-md border border-map-border bg-map-primary-strong px-2 text-sm font-semibold text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  <RotateCcw aria-hidden="true" size={15} />
                  {t('retry')}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => onRemove(photo.id)}
                className="inline-flex min-h-11 items-center justify-center gap-1 rounded-md border border-map-border bg-map-primary-strong px-2 text-sm font-semibold text-map-muted hover:border-danger/60 hover:text-danger focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <Trash2 aria-hidden="true" size={15} />
                {t('removeDraft')}
              </button>
            </div>
          </div>
        </article>
      ))}
    </div>
  )
}
