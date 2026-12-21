import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Pencil, Plus, Tag, Trash2 } from 'lucide-react'
import { BrandLogo } from '../../components/BrandLogo'
import { ConfirmDialog } from './ConfirmDialog'
import { PlaceMarkerAvatar } from './PlaceMarkerAvatar'
import { PlaceMarkerDialog } from './PlaceMarkerDialog'
import { PlaceError, placeErrorKey } from './errors'
import { useSavedPlaces } from './hooks'
import {
  MAX_PLACE_MARKERS,
  useDeletePlaceMarker,
  usePersonalPlaceMarkers,
} from './markerCategories'
import type { POICategory } from '../pois/types'

export function PlaceMarkersPage() {
  const { t } = useTranslation(['places', 'common'])
  const markersQuery = usePersonalPlaceMarkers()
  const placesQuery = useSavedPlaces()
  const deleteMutation = useDeletePlaceMarker()
  const markers = markersQuery.data ?? []
  const places = placesQuery.data ?? []

  const [dialogMarker, setDialogMarker] = useState<
    POICategory | null | undefined
  >(undefined)
  const [deleteTarget, setDeleteTarget] = useState<POICategory | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const usageByMarker = useMemo(() => {
    const counts = new Map<string, number>()
    for (const place of places) {
      if (!place.category_id) continue
      counts.set(place.category_id, (counts.get(place.category_id) ?? 0) + 1)
    }
    return counts
  }, [places])

  const deleteUsage = deleteTarget?.id
    ? (usageByMarker.get(deleteTarget.id) ?? 0)
    : 0

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleteError(null)
    try {
      await deleteMutation.mutateAsync(deleteTarget)
      setDeleteTarget(null)
    } catch (error) {
      setDeleteTarget(null)
      const key =
        error instanceof PlaceError && error.code === 'deleteError'
          ? 'markerDeleteError'
          : placeErrorKey(error, 'markerDeleteError')
      setDeleteError(key)
    }
  }

  const loadErrorKey =
    markersQuery.isError
      ? markersQuery.error instanceof PlaceError &&
        markersQuery.error.code === 'loadError'
        ? 'markerLoadError'
        : placeErrorKey(markersQuery.error, 'markerLoadError')
      : null

  return (
    <main className="min-h-dvh bg-map-primary px-4 py-6 text-map-text sm:px-6">
      <div className="mx-auto w-full max-w-3xl">
        <Link
          to="/places"
          className="inline-block text-base text-map-muted underline decoration-map-muted/40 underline-offset-4 transition-colors hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {t('markers.back')}
        </Link>

        <header className="mt-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <BrandLogo size={28} />
            <h1 className="mt-2 text-title font-semibold leading-tight sm:text-headline">
              {t('markers.title')}
            </h1>
            <p className="mt-2 text-body leading-relaxed text-map-muted">
              {t('markers.subtitle')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDialogMarker(null)}
            disabled={markers.length >= MAX_PLACE_MARKERS}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          >
            <Plus aria-hidden="true" size={20} />
            {t('markers.new')}
          </button>
        </header>

        {loadErrorKey ? (
          <p
            role="alert"
            className="mt-5 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-base leading-snug text-danger"
          >
            {t(`validation.${loadErrorKey}`, {
              defaultValue: t('markers.loadError'),
            })}
          </p>
        ) : null}

        {deleteError ? (
          <p
            role="alert"
            className="mt-5 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-base leading-snug text-danger"
          >
            {t(`validation.${deleteError}`, {
              defaultValue: t('markers.loadError'),
            })}
          </p>
        ) : null}

        {loadErrorKey ? (
          <button
            type="button"
            onClick={() => void markersQuery.refetch()}
            className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-lg border border-map-border px-4 text-base font-semibold text-map-text hover:border-mercedes-blue-gray focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {t('common:retry')}
          </button>
        ) : null}

        <div className="mt-6 grid gap-3">
          {markersQuery.isLoading && !markers.length ? (
            <p className="text-base text-map-muted">{t('common:loading')}</p>
          ) : null}

          {markers.map((marker) => {
            const usage = marker.id ? (usageByMarker.get(marker.id) ?? 0) : 0
            return (
              <article
                key={marker.id ?? marker.slug}
                className="flex items-center gap-4 rounded-xl border border-map-border bg-map-elevated p-4 text-map-text"
              >
                <PlaceMarkerAvatar category={marker} size={56} />
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-title font-semibold leading-tight">
                    {marker.name_es}
                  </h2>
                  <p className="mt-1 text-base text-map-muted">
                    {t('markers.usageCount', { count: usage })}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setDialogMarker(marker)}
                    aria-label={`${t('markers.edit')} ${marker.name_es}`}
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-map-border bg-map-primary px-3 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    <Pencil aria-hidden="true" size={17} />
                    <span className="hidden sm:inline">{t('markers.edit')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(marker)}
                    aria-label={`${t('markers.delete')} ${marker.name_es}`}
                    className="grid size-11 place-items-center rounded-lg border border-map-border bg-map-primary text-map-muted transition-colors hover:border-danger/60 hover:text-danger focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    <Trash2 aria-hidden="true" size={17} />
                  </button>
                </div>
              </article>
            )
          })}

          {!markers.length && !markersQuery.isLoading && !markersQuery.isError ? (
            <section className="rounded-2xl border border-map-border bg-map-elevated p-6 text-center">
              <span className="mx-auto grid size-14 place-items-center rounded-full border border-map-border bg-map-primary text-mercedes-accent">
                <Tag aria-hidden="true" size={26} />
              </span>
              <h2 className="mt-3 text-title font-semibold">
                {t('markers.emptyTitle')}
              </h2>
              <p className="mx-auto mt-2 max-w-md text-body leading-relaxed text-map-muted">
                {t('markers.emptyBody')}
              </p>
              <button
                type="button"
                onClick={() => setDialogMarker(null)}
                className="mt-5 inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <Plus aria-hidden="true" size={20} />
                {t('markers.emptyCta')}
              </button>
            </section>
          ) : null}
        </div>
      </div>

      <PlaceMarkerDialog
        open={dialogMarker !== undefined}
        marker={dialogMarker ?? null}
        personalCount={markers.length}
        onClose={() => setDialogMarker(undefined)}
        onSaved={() => undefined}
      />

      {deleteTarget ? (
        <ConfirmDialog
          title={t('markers.deleteTitle')}
          body={
            deleteUsage > 0
              ? t('markers.deleteBodyInUse', { count: deleteUsage })
              : t('markers.deleteBody')
          }
          confirmLabel={t('markers.deleteConfirm')}
          cancelLabel={t('form.cancel')}
          busy={deleteMutation.isPending}
          onConfirm={() => void confirmDelete()}
          onClose={() => setDeleteTarget(null)}
        />
      ) : null}
    </main>
  )
}
