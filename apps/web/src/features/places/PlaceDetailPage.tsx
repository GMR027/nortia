import {
  useRef,
  useState,
  type ChangeEvent,
} from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Edit3,
  Plus,
  RefreshCw,
  Star,
  Trash2,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocale } from '@nortia/shared/i18n'
import { FullPageLoading } from '../../components/FullPageLoading'
import { useAuth } from '../auth/AuthContext'
import {
  FALLBACK_POI_CATEGORIES,
  categoryName,
  usePOICategories,
} from '../pois/categories'
import { BlobPhoto } from './BlobPhoto'
import { ConfirmDialog } from './ConfirmDialog'
import {
  deleteSavedPlace,
  fetchPlacePhotoPaths,
  setPlaceFavorite,
  softDeletePhoto,
} from './api'
import { isNetworkError, placeErrorKey } from './errors'
import { PhotoGallery, type GalleryPhoto } from './PhotoGallery'
import { PhotoLightbox } from './PhotoLightbox'
import { useOfflinePlaces } from './OfflinePlacesContext'
import { usePlacePhotoUrls, useSavedPlace } from './hooks'
import { compressPlacePhoto, removePhotoObjects, uploadPlacePhotos } from './photos'
import { ReportPhotoDialog } from './ReportPhotoDialog'
import type { PendingPhoto, PlaceDraft } from './types'
import { MAX_PLACE_PHOTOS } from './types'

type DetailState = {
  photosPending?: boolean
} | null

function PendingDraftDetail({ draft }: { draft: PlaceDraft }) {
  const { t } = useTranslation('places')
  const { locale } = useLocale()
  const { syncing, syncNow, removeDraft } = useOfflinePlaces()
  const categoriesQuery = usePOICategories()
  const categories = categoriesQuery.data ?? FALLBACK_POI_CATEGORIES
  const category = categories.find(
    (item) => item.slug === draft.payload.category_slug,
  )
  const navigate = useNavigate()
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleRemove = async () => {
    setError(null)
    try {
      await removeDraft(draft.id)
      navigate('/places', { replace: true })
    } catch (removeError) {
      setError(placeErrorKey(removeError, 'removeDraftError'))
    }
  }

  const errorKey = error
    ? error.startsWith('validation.')
      ? error
      : `validation.${error}`
    : null

  return (
    <main className="min-h-dvh bg-map-primary px-4 py-6 text-map-text sm:px-6">
      <div className="mx-auto w-full max-w-3xl">
        <Link
          to="/places"
          className="inline-block text-base text-map-muted underline decoration-map-muted/40 underline-offset-4 hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {t('backToList')}
        </Link>

        <header className="mt-4">
          <span className="inline-flex items-center gap-2 rounded-md bg-map-primary-strong px-2.5 py-1 text-sm font-semibold text-mercedes-accent">
            <RefreshCw aria-hidden="true" size={15} />
            {t('pendingBadge')}
          </span>
          <h1 className="mt-3 text-title font-semibold leading-tight sm:text-headline">
            {draft.payload.name}
          </h1>
          {category ? (
            <p className="mt-2 inline-flex rounded-md border border-map-border px-2 py-0.5 text-base text-map-muted">
              {categoryName(category, locale)}
            </p>
          ) : null}
          <p className="mt-2 text-base text-map-muted">
            {draft.payload.address || t('noAddress')}
          </p>
        </header>

        {errorKey ? (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-base text-danger"
          >
            {t(errorKey)}
          </p>
        ) : null}

        <section className="mt-6">
          <h2 className="text-title font-semibold">{t('detail.photosTitle')}</h2>
          {draft.photos.length ? (
            <div className="mt-3 grid grid-cols-3 gap-2">
              {draft.photos.map((photo) => (
                <div
                  key={photo.id}
                  className="aspect-square overflow-hidden rounded-lg border border-map-border bg-map-primary"
                >
                  <BlobPhoto
                    photo={photo}
                    alt={t('detail.photoAlt', { name: draft.payload.name })}
                    className="h-full w-full object-cover"
                  />
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-base text-map-muted">{t('detail.noPhotos')}</p>
          )}
        </section>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => void syncNow()}
            disabled={syncing}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-60"
          >
            <RefreshCw aria-hidden="true" size={19} className={syncing ? 'animate-spin' : ''} />
            {syncing ? t('retrying') : t('retry')}
          </button>
          <button
            type="button"
            onClick={() => setConfirmRemove(true)}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-map-border bg-map-primary px-5 text-base font-semibold text-map-muted hover:border-danger/60 hover:text-danger focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <Trash2 aria-hidden="true" size={19} />
            {t('removeDraft')}
          </button>
        </div>
      </div>

      {confirmRemove ? (
        <ConfirmDialog
          title={t('removeDraftTitle')}
          body={t('removeDraftBody')}
          confirmLabel={t('removeDraftConfirm')}
          cancelLabel={t('form.cancel')}
          onConfirm={() => void handleRemove()}
          onClose={() => setConfirmRemove(false)}
        />
      ) : null}
    </main>
  )
}

export function PlaceDetailPage() {
  const { t } = useTranslation('places')
  const { locale } = useLocale()
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const state = location.state as DetailState
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const placeQuery = useSavedPlace(id)
  const { drafts, syncing, syncNow, removeDraft } = useOfflinePlaces()
  const draft = drafts.find((item) => item.id === id)
  const photoInputRef = useRef<HTMLInputElement>(null)
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null)
  const [photoToDelete, setPhotoToDelete] = useState<string | null>(null)
  const [reportPhotoId, setReportPhotoId] = useState<string | null>(null)
  const [confirmDeletePlace, setConfirmDeletePlace] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState<{ done: number; total: number } | null>(null)
  const [notice, setNotice] = useState<string | null>(
    state?.photosPending ? 'detail.pendingPhotos' : null,
  )
  const [error, setError] = useState<string | null>(null)

  const errorKey = error
    ? error.startsWith('validation.')
      ? error
      : `validation.${error}`
    : null

  const place = placeQuery.data
  const photos = place?.photos ?? []
  const photoPaths = photos.map((photo) => photo.object_path)
  const { data: photoUrls = {} } = usePlacePhotoUrls(photoPaths)
  const gallery: GalleryPhoto[] = photos.map((photo) => ({
    photo,
    url: photoUrls[photo.object_path],
  }))

  const invalidate = async () => {
    if (!user) return
    await queryClient.invalidateQueries({ queryKey: ['saved-places', user.id] })
    await queryClient.invalidateQueries({ queryKey: ['saved-place', id] })
    await queryClient.invalidateQueries({ queryKey: ['place-photo-urls'] })
  }

  const favoriteMutation = useMutation({
    mutationFn: (next: boolean) => setPlaceFavorite(id as string, next),
    onSuccess: () => void invalidate(),
  })

  const photoDeleteMutation = useMutation({
    mutationFn: (photoId: string) => softDeletePhoto(photoId),
    onSuccess: async () => {
      setLightboxIndex(null)
      setNotice('detail.photoRemoved')
      await invalidate()
    },
    onError: (deleteError) => {
      setError(placeErrorKey(deleteError, 'removePhotoError'))
    },
  })

  const handleAddPhotos = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (!files.length || !user || !place) return

    if (!navigator.onLine) {
      setError('validation.networkError')
      return
    }

    const remaining = MAX_PLACE_PHOTOS - photos.length
    if (files.length > remaining) setError('validation.photoLimit')

    setUploading(true)
    setError(null)
    const next: PendingPhoto[] = []

    try {
      for (const file of files.slice(0, remaining)) {
        try {
          const compressed = await compressPlacePhoto(file)
          next.push({
            id: crypto.randomUUID(),
            blob: compressed,
            fileName: compressed.name,
            mimeType: compressed.type || 'image/jpeg',
            sizeBytes: compressed.size,
          })
        } catch (photoError) {
          setError(placeErrorKey(photoError, 'photoError'))
        }
      }

      if (!next.length) return

      setUploadProgress({ done: 0, total: next.length })
      const result = await uploadPlacePhotos(
        user.id,
        place.id,
        next,
        (done, total) => setUploadProgress({ done, total }),
      )

      if (result.failed.length) {
        setError('validation.photoUploadError')
      } else {
        setNotice(null)
      }

      await invalidate()
    } catch (uploadError) {
      setError(
        isNetworkError(uploadError)
          ? 'validation.networkError'
          : placeErrorKey(uploadError, 'photoUploadError'),
      )
    } finally {
      setUploading(false)
      setUploadProgress(null)
    }
  }

  const handleDeletePlace = async () => {
    if (!user || !place) return
    setDeleting(true)
    setError(null)

    try {
      const paths = await fetchPlacePhotoPaths(place.id)
      await removePhotoObjects(paths)
      await deleteSavedPlace(place.id)
      if (draft) await removeDraft(draft.id)
      await queryClient.invalidateQueries({
        queryKey: ['saved-places', user.id],
      })
      navigate('/places', { replace: true })
    } catch (deleteError) {
      setError(placeErrorKey(deleteError, 'deleteError'))
    } finally {
      setDeleting(false)
    }
  }

  if (placeQuery.isLoading) return <FullPageLoading />

  if (!place) {
    if (draft) return <PendingDraftDetail draft={draft} />
    return (
      <main className="min-h-dvh bg-map-primary px-4 py-6 text-map-text sm:px-6">
        <div className="mx-auto w-full max-w-2xl">
          <h1 className="text-title font-semibold">{t('notFound')}</h1>
          <Link
            to="/places"
            className="mt-4 inline-block text-base text-mercedes-accent underline decoration-mercedes-accent/40 underline-offset-4"
          >
            {t('backToList')}
          </Link>
        </div>
      </main>
    )
  }

  const category = place.category
  const currentPhotoId =
    lightboxIndex !== null ? gallery[lightboxIndex]?.photo.id : null

  return (
    <main className="min-h-dvh bg-map-primary px-4 py-6 text-map-text sm:px-6">
      <div className="mx-auto w-full max-w-3xl">
        <Link
          to="/places"
          className="inline-block text-base text-map-muted underline decoration-map-muted/40 underline-offset-4 hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {t('backToList')}
        </Link>

        <header className="mt-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-base font-semibold uppercase tracking-[0.18em] text-mercedes-accent">
                Nortia
              </p>
              <h1 className="mt-2 text-title font-semibold leading-tight sm:text-headline">
                {place.name}
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {category ? (
                  <span className="rounded-md border border-map-border px-2 py-0.5 text-base text-map-muted">
                    {categoryName(category, locale)}
                  </span>
                ) : null}
                {place.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md border border-map-border/80 px-2 py-0.5 text-sm text-map-muted"
                  >
                    {tag}
                  </span>
                ))}
              </div>
              <p className="mt-2 text-base text-map-muted">
                {place.address || t('noAddress')}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => favoriteMutation.mutate(!place.is_favorite)}
                aria-pressed={place.is_favorite}
                disabled={favoriteMutation.isPending}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-map-border bg-map-primary px-3 text-base font-semibold text-map-text hover:border-mercedes-blue-gray focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-60"
              >
                <Star
                  aria-hidden="true"
                  size={19}
                  className={
                    place.is_favorite
                      ? 'fill-mercedes-accent text-mercedes-accent'
                      : 'text-map-muted'
                  }
                />
                {place.is_favorite ? t('favorite') : t('favoriteAdd')}
              </button>
              <Link
                to={`/places/${place.id}/edit`}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-map-border bg-map-primary px-3 text-base font-semibold text-map-text hover:border-mercedes-blue-gray focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <Edit3 aria-hidden="true" size={18} />
                {t('detail.edit')}
              </Link>
              <button
                type="button"
                onClick={() => setConfirmDeletePlace(true)}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-map-border bg-map-primary px-3 text-base font-semibold text-map-muted hover:border-danger/60 hover:text-danger focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <Trash2 aria-hidden="true" size={18} />
                {t('detail.delete')}
              </button>
            </div>
          </div>
        </header>

        {notice && !(notice === 'detail.pendingPhotos' && !draft) ? (
          <p
            role="status"
            className="mt-4 rounded-xl border border-success/40 bg-success/10 px-4 py-3 text-base text-success"
          >
            {t(notice)}
          </p>
        ) : null}

        {state?.photosPending && draft && place ? (
          <button
            type="button"
            onClick={() => void syncNow()}
            disabled={syncing}
            className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-lg border border-map-border px-4 text-base font-semibold text-map-text hover:border-mercedes-blue-gray focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-60"
          >
            <RefreshCw aria-hidden="true" size={17} />
            {syncing ? t('retrying') : t('retry')}
          </button>
        ) : null}

        {errorKey ? (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-base leading-snug text-danger"
          >
            {t(errorKey)}
          </p>
        ) : null}

        <section className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-title font-semibold">{t('detail.photosTitle')}</h2>
            <div className="flex items-center gap-2">
              <span className="text-base text-map-muted">
                {photos.length} / {MAX_PLACE_PHOTOS}
              </span>
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                disabled={uploading || photos.length >= MAX_PLACE_PHOTOS}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-mercedes-accent px-4 text-base font-semibold text-accent-contrast hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60"
              >
                {uploading ? (
                  <RefreshCw aria-hidden="true" size={18} className="animate-spin" />
                ) : (
                  <Plus aria-hidden="true" size={18} />
                )}
                {uploading && uploadProgress
                  ? t('form.uploadingPhotos', uploadProgress)
                  : t('detail.addPhotos')}
              </button>
            </div>
          </div>

          <div className="mt-3">
            <PhotoGallery
              photos={gallery}
              placeName={place.name}
              onOpen={setLightboxIndex}
            />
          </div>

          <input
            ref={photoInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            aria-label={t('detail.addPhotos')}
            onChange={(event) => void handleAddPhotos(event)}
            className="sr-only"
          />
        </section>

        {place.description ? (
          <section className="mt-6 rounded-xl border border-map-border bg-map-elevated p-4">
            <h2 className="text-title font-semibold">
              {t('form.descriptionLabel')}
            </h2>
            <p className="mt-2 whitespace-pre-line text-body leading-relaxed text-map-muted">
              {place.description}
            </p>
          </section>
        ) : null}

        <section className="mt-6 rounded-xl border border-map-border bg-map-elevated p-4">
          <h2 className="text-title font-semibold">{t('form.locationLabel')}</h2>
          <p className="mt-2 text-base text-map-muted">
            {place.latitude.toFixed(5)}, {place.longitude.toFixed(5)}
          </p>
        </section>
      </div>

      {lightboxIndex !== null ? (
        <PhotoLightbox
          photos={gallery}
          index={lightboxIndex}
          placeName={place.name}
          onClose={() => setLightboxIndex(null)}
          onPrevious={() =>
            setLightboxIndex((current) =>
              current === null ? 0 : (current - 1 + gallery.length) % gallery.length,
            )
          }
          onNext={() =>
            setLightboxIndex((current) =>
              current === null ? 0 : (current + 1) % gallery.length,
            )
          }
          onDelete={() => {
            if (!currentPhotoId) return
            setPhotoToDelete(currentPhotoId)
            setLightboxIndex(null)
          }}
          onReport={() => {
            if (currentPhotoId) setReportPhotoId(currentPhotoId)
          }}
        />
      ) : null}

      {photoToDelete ? (
        <ConfirmDialog
          title={t('detail.removePhotoTitle')}
          body={t('detail.removePhotoBody')}
          confirmLabel={t('detail.removePhotoConfirm')}
          cancelLabel={t('form.cancel')}
          onConfirm={() => {
            photoDeleteMutation.mutate(photoToDelete)
            setPhotoToDelete(null)
          }}
          onClose={() => setPhotoToDelete(null)}
        />
      ) : null}

      {confirmDeletePlace ? (
        <ConfirmDialog
          title={t('detail.deleteTitle')}
          body={t('detail.deleteBody')}
          confirmLabel={t('detail.deleteConfirm')}
          cancelLabel={t('form.cancel')}
          busy={deleting}
          onConfirm={() => void handleDeletePlace()}
          onClose={() => setConfirmDeletePlace(false)}
        />
      ) : null}

      {reportPhotoId ? (
        <ReportPhotoDialog
          photoId={reportPhotoId}
          onClose={() => setReportPhotoId(null)}
        />
      ) : null}
    </main>
  )
}
