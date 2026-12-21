import {
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Camera, LoaderCircle, Plus, Star, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocale } from '@nortia/shared/i18n'
import { INITIAL_VIEW } from '../../map/config'
import { useAuth } from '../auth/AuthContext'
import { categoryName } from '../pois/categories'
import { BlobPhoto } from './BlobPhoto'
import { PlaceCategoryBadge } from './PlaceCategoryBadge'
import { PlaceMarkerDialog } from './PlaceMarkerDialog'
import { placeErrorKey, isNetworkError } from './errors'
import { uploadPlacePhotos } from './photos'
import { useOfflinePlaces } from './OfflinePlacesContext'
import { PlacePickerMap } from './PlacePickerMap'
import {
  firstValidationKey,
  normalizeTags,
  placeSchema,
} from './schemas'
import { updateSavedPlace, upsertSavedPlace } from './api'
import type { PendingPhoto, PlaceInput, SavedPlace } from './types'
import { MAX_PLACE_PHOTOS, MAX_PLACE_TAGS } from './types'
import { compressPlacePhoto } from './photos'
import type { POICategory } from '../pois/types'
import { useMutation } from '@tanstack/react-query'
import { FormAlert } from '../auth/FormAlert'

const inputClass =
  'mt-2 min-h-12 w-full rounded-lg border border-map-border bg-map-primary px-4 text-base text-map-text placeholder:text-map-muted/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'

const labelClass = 'block text-base font-semibold text-map-text'

const primaryButtonClass =
  'inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

type SavedPlaceFormProps = {
  mode: 'create' | 'edit'
  place?: SavedPlace | null
  categories: POICategory[]
  initialCoordinates?: { latitude: number; longitude: number }
  initialName?: string
  initialAddress?: string
  initialCategorySlug?: string
}

function defaultCoordinates() {
  return {
    latitude: INITIAL_VIEW.center[1],
    longitude: INITIAL_VIEW.center[0],
  }
}

export function SavedPlaceForm({
  mode,
  place,
  categories,
  initialCoordinates,
  initialName,
  initialAddress,
  initialCategorySlug,
}: SavedPlaceFormProps) {
  const { t } = useTranslation(['places', 'common'])
  const { locale } = useLocale()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const { saveDraft, queuePhotos } = useOfflinePlaces()
  const placeIdRef = useRef(place?.id ?? crypto.randomUUID())

  const coords = initialCoordinates ?? defaultCoordinates()
  const [name, setName] = useState(place?.name ?? initialName ?? '')
  const [description, setDescription] = useState(place?.description ?? '')
  const [categorySlug, setCategorySlug] = useState(
    place?.category?.slug ??
      categories.find((category) => category.id === place?.category_id)?.slug ??
      initialCategorySlug ??
      '',
  )
  const [tags, setTags] = useState(place?.tags ?? [])
  const [tagInput, setTagInput] = useState('')
  const [address, setAddress] = useState(place?.address ?? initialAddress ?? '')
  const [isFavorite, setIsFavorite] = useState(place?.is_favorite ?? false)
  const [latitude, setLatitude] = useState(coords.latitude)
  const [longitude, setLongitude] = useState(coords.longitude)
  const [photos, setPhotos] = useState<PendingPhoto[]>([])
  const [compressing, setCompressing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(
    null,
  )
  const [extraCategories, setExtraCategories] = useState<POICategory[]>([])
  const [markerDialogOpen, setMarkerDialogOpen] = useState(false)
  const photoInputRef = useRef<HTMLInputElement>(null)

  const allCategories = [
    ...categories,
    ...extraCategories.filter(
      (extra) => !categories.some((category) => category.slug === extra.slug),
    ),
  ]
  const globalCategories = allCategories.filter((category) => !category.user_id)
  const personalCategories = allCategories.filter((category) =>
    Boolean(category.user_id),
  )

  const existingPhotos = place?.photos.length ?? 0
  const remainingPhotos = Math.max(
    0,
    MAX_PLACE_PHOTOS - existingPhotos - photos.length,
  )

  const saveMutation = useMutation({
    mutationFn: async (input: PlaceInput) => {
      if (!user) throw new Error('saveError')
      if (mode === 'create') {
        await upsertSavedPlace(placeIdRef.current, user.id, input)
        return
      }
      await updateSavedPlace(placeIdRef.current, input)
    },
  })

  const selectedCategory =
    allCategories.find((category) => category.slug === categorySlug) ??
    allCategories.find((category) => category.slug === initialCategorySlug)
  const selectedCategoryId = selectedCategory?.id ?? null
  const selectedCategorySlug = selectedCategory?.slug ?? ''

  const handleMarkerSaved = (saved: POICategory) => {
    setExtraCategories((current) =>
      current.some((category) => category.slug === saved.slug)
        ? current
        : [...current, saved],
    )
    setCategorySlug(saved.slug)
  }

  const addTag = () => {
    const clean = tagInput.trim()
    if (!clean) return
    if (tags.length >= MAX_PLACE_TAGS) {
      setError('tagsLimit')
      return
    }
    setTags(normalizeTags([...tags, clean]))
    setTagInput('')
  }

  const onTagKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault()
      addTag()
    }
    if (event.key === 'Backspace' && !tagInput && tags.length) {
      setTags(tags.slice(0, -1))
    }
  }

  const onFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (!files.length) return

    if (files.length > remainingPhotos) {
      setError('photoLimit')
    }

    setCompressing(true)
    setError(null)
    const next: PendingPhoto[] = []

    try {
      for (const file of files.slice(0, remainingPhotos)) {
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
    } finally {
      setCompressing(false)
    }

    if (next.length) setPhotos((current) => [...current, ...next])
  }

  const removePhoto = (id: string) => {
    setPhotos((current) => current.filter((photo) => photo.id !== id))
  }

  const toggleLocalOnly = (id: string) => {
    setPhotos((current) =>
      current.map((photo) =>
        photo.id === id
          ? { ...photo, localOnly: !photo.localOnly }
          : photo,
      ),
    )
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)

    const parsed = placeSchema.safeParse({
      name,
      description,
      category_id: selectedCategoryId,
      category_slug: selectedCategorySlug,
      tags,
      latitude,
      longitude,
      address,
      is_favorite: isFavorite,
    })

    if (!parsed.success) {
      setError(`validation.${firstValidationKey(parsed.error)}`)
      return
    }

    if (!user) {
      setError('validation.saveError')
      return
    }

    if (mode === 'edit' && !navigator.onLine) {
      setError('validation.offlineEdit')
      return
    }

    if (mode === 'create' && !navigator.onLine) {
      setBusy(true)
      try {
        await saveDraft(placeIdRef.current, parsed.data, photos)
        navigate('/places', { replace: true, state: { offline: true } })
      } catch (saveError) {
        setError(`validation.${placeErrorKey(saveError, 'saveError')}`)
      } finally {
        setBusy(false)
      }
      return
    }

    setBusy(true)
    const localOnlyPhotos = photos.filter((photo) => photo.localOnly)
    const uploadablePhotos = photos.filter((photo) => !photo.localOnly)
    setProgress(
      uploadablePhotos.length
        ? { done: 0, total: uploadablePhotos.length }
        : null,
    )

    try {
      await saveMutation.mutateAsync(parsed.data)

      if (uploadablePhotos.length) {
        const uploaded = await uploadPlacePhotos(
          user.id,
          placeIdRef.current,
          uploadablePhotos,
          (done, total) => setProgress({ done, total }),
        )

        if (uploaded.failed.length > 0) {
          const pending = [...uploaded.failed, ...localOnlyPhotos]
          if (mode === 'create') {
            await saveDraft(placeIdRef.current, parsed.data, pending)
            await queryClient.invalidateQueries({
              queryKey: ['saved-places', user.id],
            })
            navigate(`/places/${placeIdRef.current}`, {
              replace: true,
              state: { photosPending: true },
            })
          } else {
            await queuePhotos(placeIdRef.current, pending)
            setPhotos([])
            setError('validation.photoUploadError')
          }
          return
        }
      }

      if (localOnlyPhotos.length) {
        await queuePhotos(placeIdRef.current, localOnlyPhotos)
      }

      await queryClient.invalidateQueries({
        queryKey: ['saved-places', user.id],
      })
      await queryClient.invalidateQueries({
        queryKey: ['saved-place', placeIdRef.current],
      })
      await queryClient.invalidateQueries({
        queryKey: ['place-photo-urls'],
      })

      navigate(`/places/${placeIdRef.current}`, { replace: true })
    } catch (submitError) {
      if (mode === 'create' && isNetworkError(submitError)) {
        try {
          await saveDraft(placeIdRef.current, parsed.data, photos)
          navigate('/places', { replace: true, state: { offline: true } })
          return
        } catch (draftError) {
          setError(`validation.${placeErrorKey(draftError, 'saveError')}`)
          return
        }
      }

      setError(`validation.${placeErrorKey(submitError, 'saveError')}`)
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  const errorKey = error
    ? error.startsWith('validation.')
      ? error
      : `validation.${error}`
    : null

  return (
    <>
      <form onSubmit={(event) => void handleSubmit(event)} className="grid gap-5">
        {errorKey ? <FormAlert message={t(errorKey)} /> : null}

      <div>
        <label htmlFor="place-name" className={labelClass}>
          {t('places:form.nameLabel')}
        </label>
        <input
          id="place-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={t('places:form.namePlaceholder')}
          maxLength={80}
          className={inputClass}
          autoComplete="off"
        />
      </div>

      <div>
        <label htmlFor="place-description" className={labelClass}>
          {t('places:form.descriptionLabel')}
        </label>
        <textarea
          id="place-description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder={t('places:form.descriptionPlaceholder')}
          maxLength={1000}
          rows={4}
          className={`${inputClass} min-h-28 py-3`}
        />
      </div>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="place-category" className={labelClass}>
            {t('places:form.categoryLabel')}
          </label>
          <button
            type="button"
            onClick={() => setMarkerDialogOpen(true)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-map-border bg-map-primary px-3 text-sm font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <Plus aria-hidden="true" size={16} />
            {t('places:form.createMarker')}
          </button>
        </div>
        <select
          id="place-category"
          value={selectedCategorySlug}
          onChange={(event) => setCategorySlug(event.target.value)}
          className={inputClass}
        >
          <option value="">{t('places:form.categoryPlaceholder')}</option>
          <optgroup label={t('places:form.generalCategories')}>
            {globalCategories.map((category) => (
              <option key={category.slug} value={category.slug}>
                {categoryName(category, locale)}
              </option>
            ))}
          </optgroup>
          {personalCategories.length > 0 ? (
            <optgroup label={t('places:form.myMarkers')}>
              {personalCategories.map((category) => (
                <option key={category.slug} value={category.slug}>
                  {categoryName(category, locale)}
                </option>
              ))}
            </optgroup>
          ) : null}
        </select>
        {selectedCategory ? (
          <PlaceCategoryBadge category={selectedCategory} className="mt-2" />
        ) : null}
        <p className="mt-2 text-sm leading-snug text-map-muted">
          {t('places:form.markerHint')}
        </p>
      </div>

      <div>
        <label htmlFor="place-address" className={labelClass}>
          {t('places:form.addressLabel')}
        </label>
        <input
          id="place-address"
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          placeholder={t('places:form.addressPlaceholder')}
          maxLength={200}
          className={inputClass}
          autoComplete="street-address"
        />
      </div>

      <div>
        <span className={labelClass}>{t('places:form.tagsLabel')}</span>
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-map-border bg-map-primary p-2">
          {tags.map((tag) => (
            <span
              key={tag}
              className="inline-flex min-h-9 items-center gap-1 rounded-full border border-map-border px-3 text-base text-map-text"
            >
              {tag}
              <button
                type="button"
                onClick={() => setTags(tags.filter((item) => item !== tag))}
                aria-label={t('places:form.removeTag')}
                className="rounded-full p-0.5 text-map-muted hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <X aria-hidden="true" size={15} />
              </button>
            </span>
          ))}
          <input
            value={tagInput}
            onChange={(event) => setTagInput(event.target.value)}
            onKeyDown={onTagKeyDown}
            placeholder={t('places:form.tagsPlaceholder')}
            maxLength={24}
            className="min-h-10 min-w-32 flex-1 bg-transparent px-2 text-base text-map-text placeholder:text-map-muted/70 focus-visible:outline-none"
            aria-label={t('places:form.tagsLabel')}
          />
          <button
            type="button"
            onClick={addTag}
            className="grid size-10 place-items-center rounded-lg border border-map-border text-mercedes-accent hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            aria-label={t('places:form.addTag')}
          >
            <Plus aria-hidden="true" size={18} />
          </button>
        </div>
      </div>

      <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-map-border bg-map-primary px-4">
        <input
          type="checkbox"
          checked={isFavorite}
          onChange={(event) => setIsFavorite(event.target.checked)}
          className="size-6 accent-mercedes-accent"
        />
        <Star
          aria-hidden="true"
          size={20}
          className={isFavorite ? 'text-mercedes-accent' : 'text-map-muted'}
        />
        <span className="text-base font-semibold text-map-text">
          {t('places:form.favoriteLabel')}
        </span>
      </label>

      <div>
        <span className={labelClass}>{t('places:form.locationLabel')}</span>
        <div className="mt-2">
          <PlacePickerMap
            latitude={latitude}
            longitude={longitude}
            onChange={(nextLatitude, nextLongitude) => {
              setLatitude(nextLatitude)
              setLongitude(nextLongitude)
            }}
            label={t('places:form.locationLabel')}
          />
        </div>
        <p className="mt-2 text-base leading-snug text-map-muted">
          {t('places:form.locationHelp')}
        </p>
      </div>

      <div>
        <div className="flex items-center justify-between gap-3">
          <span className={labelClass}>{t('places:form.photosLabel')}</span>
          <span className="text-base text-map-muted">
            {photos.length + existingPhotos} / {MAX_PLACE_PHOTOS}
          </span>
        </div>

        {mode === 'edit' && existingPhotos > 0 ? (
          <p className="mt-2 text-base leading-snug text-map-muted">
            {t('places:form.existingPhotos')}
          </p>
        ) : null}

        <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
          {photos.map((photo) => (
            <div key={photo.id} className="relative aspect-square overflow-hidden rounded-lg border border-map-border">
              <BlobPhoto
                photo={photo}
                alt={t('places:form.photosLabel')}
                className="h-full w-full object-cover"
              />
              <button
                type="button"
                onClick={() => removePhoto(photo.id)}
                aria-label={t('places:form.deletePhoto')}
                className="absolute right-1 top-1 grid size-8 place-items-center rounded-full bg-map-primary-strong/90 text-map-text shadow-panel focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <X aria-hidden="true" size={16} />
              </button>
              <button
                type="button"
                onClick={() => toggleLocalOnly(photo.id)}
                aria-pressed={Boolean(photo.localOnly)}
                className={`absolute inset-x-1 bottom-1 rounded-md px-1.5 py-1 text-xs font-semibold shadow-panel focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                  photo.localOnly
                    ? 'bg-mercedes-accent text-accent-contrast'
                    : 'bg-map-primary-strong/90 text-map-text'
                }`}
              >
                {photo.localOnly
                  ? t('places:form.localOnlyActive')
                  : t('places:form.localOnly')}
              </button>
            </div>
          ))}

          {remainingPhotos > 0 ? (
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              disabled={compressing}
              className="flex aspect-square min-h-24 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-mercedes-blue-gray/70 bg-map-primary px-2 text-center text-sm text-map-muted transition-colors hover:border-mercedes-accent hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-60"
            >
              {compressing ? (
                <LoaderCircle aria-hidden="true" size={22} className="animate-spin" />
              ) : (
                <Camera aria-hidden="true" size={22} />
              )}
              <span>{t('places:form.addPhoto')}</span>
            </button>
          ) : null}
        </div>

        <input
          ref={photoInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          aria-label={t('places:form.addPhoto')}
          onChange={(event) => void onFiles(event)}
          className="sr-only"
        />
        <p className="mt-2 text-base leading-snug text-map-muted">
          {t('places:form.photoHelp')}
        </p>
      </div>

      <div className="mt-2 grid gap-3">
        <button type="submit" className={primaryButtonClass} disabled={busy || compressing}>
          {busy
            ? progress
              ? t('places:form.uploadingPhotos', progress)
              : t('places:form.saving')
            : t('places:form.save')}
        </button>
        <button
          type="button"
          onClick={() => navigate(mode === 'create' ? '/places' : `/places/${placeIdRef.current}`)}
          className="min-h-12 text-base font-medium text-map-muted underline decoration-map-muted/40 underline-offset-4 transition-colors hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {t('places:form.cancel')}
        </button>
      </div>
      </form>
      <PlaceMarkerDialog
        open={markerDialogOpen}
        marker={null}
        personalCount={personalCategories.length}
        onClose={() => setMarkerDialogOpen(false)}
        onSaved={handleMarkerSaved}
      />
    </>
  )
}
