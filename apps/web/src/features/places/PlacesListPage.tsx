import { useMemo, useState } from 'react'
import { useIsRestoring } from '@tanstack/react-query'
import { Link, useLocation } from 'react-router-dom'
import { FullPageLoading } from '../../components/FullPageLoading'
import { BrandLogo } from '../../components/BrandLogo'
import {
  Camera,
  ChevronRight,
  Plus,
  RefreshCw,
  Star,
  Tag,
  Trash2,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { PlaceCategoryBadge } from './PlaceCategoryBadge'
import { BlobPhoto } from './BlobPhoto'
import { CachedPhotoImage } from './CachedPhotoImage'
import { ConfirmDialog } from './ConfirmDialog'
import { SyncIndicator } from '../sync/SyncIndicator'
import { usePlacePhotoUrls, useSavedPlaces } from './hooks'
import { useOfflinePlaces } from './OfflinePlacesContext'
import type { PlaceDraft, SavedPlace } from './types'

type ListState = {
  offline?: boolean
  photosPending?: boolean
} | null

function PlaceCard({
  place,
  thumbnailPath,
  thumbnailUrl,
  pendingPhotos,
  localPhotos,
}: {
  place: SavedPlace
  thumbnailPath?: string
  thumbnailUrl?: string
  pendingPhotos: boolean
  localPhotos: boolean
}) {
  const { t } = useTranslation('places')

  return (
    <Link
      to={`/places/${place.id}`}
      className="group flex gap-4 rounded-xl border border-map-border bg-map-elevated p-4 text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
    >
      <div className="size-24 shrink-0 overflow-hidden rounded-lg border border-map-border bg-map-primary">
        {thumbnailPath ? (
          <CachedPhotoImage
            path={thumbnailPath}
            url={thumbnailUrl}
            alt={t('detail.photoAlt', { name: place.name })}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="grid h-full place-items-center text-map-muted">
            <Camera aria-hidden="true" size={26} />
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <h2 className="min-w-0 text-title font-semibold leading-tight">
            {place.name}
          </h2>
          {place.is_favorite ? (
            <Star
              aria-label={t('favorite')}
              size={22}
              className="shrink-0 fill-mercedes-accent text-mercedes-accent"
            />
          ) : null}
        </div>

        {place.category ? (
          <PlaceCategoryBadge category={place.category} className="mt-1" />
        ) : null}

        <p className="mt-2 truncate text-base text-map-muted">
          {place.address || t('noAddress')}
        </p>

        <div className="mt-2 flex flex-wrap items-center gap-2">
          {place.tags.slice(0, 3).map((tag) => (
            <span
              key={tag}
              className="rounded-md border border-map-border/80 px-2 py-0.5 text-sm text-map-muted"
            >
              {tag}
            </span>
          ))}
          {pendingPhotos ? (
            <span className="rounded-md border border-warning/50 bg-warning/10 px-2 py-0.5 text-sm text-warning">
              {t('photosPending')}
            </span>
          ) : null}
          {localPhotos ? (
            <span className="rounded-md border border-mercedes-accent/50 bg-mercedes-accent/10 px-2 py-0.5 text-sm text-mercedes-accent">
              {t('photosLocalOnly')}
            </span>
          ) : null}
        </div>

        <div className="mt-3 flex items-center justify-between gap-2 text-base text-map-muted">
          <span className="inline-flex items-center gap-1.5">
            <Camera aria-hidden="true" size={17} />
            {t('photoCount', { count: place.photos.length })}
          </span>
          <ChevronRight
            aria-hidden="true"
            size={20}
            className="text-mercedes-accent transition-transform group-hover:translate-x-0.5"
          />
        </div>
      </div>
    </Link>
  )
}

function PendingCard({
  draft,
  syncing,
  onRetry,
  onRemove,
}: {
  draft: PlaceDraft
  syncing: boolean
  onRetry: () => void
  onRemove: () => void
}) {
  const { t } = useTranslation('places')

  return (
    <article className="rounded-xl border border-dashed border-mercedes-accent/80 bg-map-elevated p-4 text-map-text">
      <div className="flex items-start justify-between gap-3">
        <span className="inline-flex items-center gap-2 rounded-md bg-map-primary-strong px-2.5 py-1 text-sm font-semibold text-mercedes-accent">
          <RefreshCw aria-hidden="true" size={15} />
          {t('pendingBadge')}
        </span>
        <span className="text-base text-map-muted">
          {t('photoCount', { count: draft.photos.length })}
        </span>
      </div>

      <div className="mt-3 flex gap-4">
        <div className="size-20 shrink-0 overflow-hidden rounded-lg border border-map-border bg-map-primary">
          {draft.photos[0] ? (
            <BlobPhoto
              photo={draft.photos[0]}
              alt={draft.payload.name}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="grid h-full place-items-center text-map-muted">
              <Camera aria-hidden="true" size={24} />
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-title font-semibold leading-tight">
            {draft.payload.name}
          </h2>
          <p className="mt-1 truncate text-base text-map-muted">
            {draft.payload.address || t('noAddress')}
          </p>
          {draft.error ? (
            <p className="mt-1 text-sm leading-snug text-warning">
              {t(`validation.${draft.error}`, {
                defaultValue: t('syncError'),
              })}
            </p>
          ) : null}
        </div>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={onRetry}
          disabled={syncing}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-map-border bg-map-primary px-4 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-60"
        >
          <RefreshCw
            aria-hidden="true"
            size={17}
            className={syncing ? 'animate-spin' : ''}
          />
          {syncing ? t('retrying') : t('retry')}
        </button>
        <button
          type="button"
          onClick={onRemove}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-map-border bg-map-primary px-4 text-base font-semibold text-map-muted transition-colors hover:border-danger/60 hover:text-danger focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <Trash2 aria-hidden="true" size={17} />
          {t('removeDraft')}
        </button>
      </div>
    </article>
  )
}

export function PlacesListPage() {
  const { t } = useTranslation('places')
  const location = useLocation()
  const state = location.state as ListState
  const placesQuery = useSavedPlaces()
  const isRestoring = useIsRestoring()
  const {
    drafts,
    queuedPhotos,
    syncing,
    syncError,
    syncNow,
    removeDraft,
  } = useOfflinePlaces()
  const [draftToRemove, setDraftToRemove] = useState<PlaceDraft | null>(null)
  const [removeError, setRemoveError] = useState<string | null>(null)

  const places = placesQuery.data ?? []
  const serverIds = useMemo(() => new Set(places.map((place) => place.id)), [places])
  const pendingNew = drafts.filter((draft) => !serverIds.has(draft.id))
  const pendingPhotoIds = new Set(
    queuedPhotos
      .filter((photo) => !photo.localOnly)
      .map((photo) => photo.placeId),
  )
  const localPhotoIds = new Set(
    queuedPhotos
      .filter((photo) => photo.localOnly)
      .map((photo) => photo.placeId),
  )

  const thumbnailPaths = places
    .map((place) => place.photos[0]?.object_path)
    .filter((path): path is string => Boolean(path))
  const { data: thumbnailUrls = {} } = usePlacePhotoUrls(thumbnailPaths)

  const handleRemove = async () => {
    if (!draftToRemove) return
    setRemoveError(null)
    try {
      await removeDraft(draftToRemove.id)
      setDraftToRemove(null)
    } catch {
      setRemoveError('removeDraftError')
    }
  }

  const syncNotice = syncError
    ? t(`validation.${syncError}`, { defaultValue: t('syncError') })
    : null
  const notice = state?.offline && pendingNew.length > 0
    ? t('offlineNotice')
    : state?.photosPending && queuedPhotos.length > 0
      ? t('offlinePhotosNotice')
      : syncNotice

  if (isRestoring && placesQuery.isLoading) return <FullPageLoading />

  return (
    <main className="min-h-dvh bg-map-primary px-4 py-6 text-map-text sm:px-6">
      <div className="mx-auto w-full max-w-3xl">
        <Link
          to="/map"
          className="inline-block text-base text-map-muted underline decoration-map-muted/40 underline-offset-4 transition-colors hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {t('backToMap')}
        </Link>

        <header className="mt-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <BrandLogo size={28} />
            <h1 className="mt-2 text-title font-semibold leading-tight sm:text-headline">
              {t('title')}
            </h1>
            <p className="mt-2 text-body leading-relaxed text-map-muted">
              {t('subtitle')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <SyncIndicator />
            <Link
              to="/places/markers"
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-map-border bg-map-primary px-5 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:w-auto"
            >
              <Tag aria-hidden="true" size={19} />
              {t('markers.manage')}
            </Link>
            <Link
              to="/places/new"
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:w-auto"
            >
              <Plus aria-hidden="true" size={20} />
              {t('newPlace')}
            </Link>
          </div>
        </header>

        {notice ? (
          <p
            role="status"
            className="mt-5 rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 text-base leading-snug text-warning"
          >
            {notice}
          </p>
        ) : null}

        {removeError ? (
          <p
            role="alert"
            className="mt-5 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-base leading-snug text-danger"
          >
            {t(removeError)}
          </p>
        ) : null}

        {placesQuery.isError ? (
          <p
            role="alert"
            className="mt-5 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-base leading-snug text-danger"
          >
            {t('loadError')}
          </p>
        ) : null}

        {syncError ? (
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

        <div className="mt-6 grid gap-3">
          {pendingNew.map((draft) => (
            <PendingCard
              key={draft.id}
              draft={draft}
              syncing={syncing}
              onRetry={() => void syncNow()}
              onRemove={() => setDraftToRemove(draft)}
            />
          ))}

          {places.map((place) => (
            <PlaceCard
              key={place.id}
              place={place}
              thumbnailPath={place.photos[0]?.object_path}
              thumbnailUrl={
                place.photos[0]
                  ? thumbnailUrls[place.photos[0].object_path]
                  : undefined
              }
              pendingPhotos={pendingPhotoIds.has(place.id)}
              localPhotos={localPhotoIds.has(place.id)}
            />
          ))}

          {!places.length && !pendingNew.length && !placesQuery.isLoading ? (
            <section className="rounded-2xl border border-map-border bg-map-elevated p-6 text-center">
              <h2 className="text-title font-semibold">{t('emptyTitle')}</h2>
              <p className="mx-auto mt-2 max-w-md text-body leading-relaxed text-map-muted">
                {t('emptyBody')}
              </p>
              <Link
                to="/places/new"
                className="mt-5 inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <Plus aria-hidden="true" size={20} />
                {t('emptyCta')}
              </Link>
            </section>
          ) : null}
        </div>
      </div>

      {draftToRemove ? (
        <ConfirmDialog
          title={t('removeDraftTitle')}
          body={t('removeDraftBody')}
          confirmLabel={t('removeDraftConfirm')}
          cancelLabel={t('form.cancel')}
          onConfirm={() => void handleRemove()}
          onClose={() => setDraftToRemove(null)}
        />
      ) : null}
    </main>
  )
}
