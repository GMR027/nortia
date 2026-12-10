import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { FullPageLoading } from '../../components/FullPageLoading'
import { FALLBACK_POI_CATEGORIES, usePOICategories } from '../pois/categories'
import { SavedPlaceForm } from './SavedPlaceForm'
import { useSavedPlace } from './hooks'

function numberParam(value: string | null): number | null {
  if (!value) return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

export function PlaceFormPage() {
  const { t } = useTranslation('places')
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const isEdit = Boolean(id)
  const placeQuery = useSavedPlace(isEdit ? id : undefined)
  const categoriesQuery = usePOICategories()
  const categories = categoriesQuery.data ?? FALLBACK_POI_CATEGORIES

  const latitude = numberParam(searchParams.get('lat'))
  const longitude = numberParam(searchParams.get('lng'))
  const initialCoordinates =
    latitude !== null && longitude !== null
      ? { latitude, longitude }
      : undefined

  if (isEdit && placeQuery.isLoading) return <FullPageLoading />

  if (isEdit && placeQuery.isError) {
    return (
      <main className="min-h-dvh bg-map-primary px-4 py-6 text-map-text sm:px-6">
        <div className="mx-auto w-full max-w-2xl">
          <h1 className="text-title font-semibold">{t('loadError')}</h1>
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

  if (isEdit && !placeQuery.data) {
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

  const place = placeQuery.data ?? null

  return (
    <main className="min-h-dvh bg-map-primary px-4 py-6 text-map-text sm:px-6">
      <div className="mx-auto w-full max-w-2xl">
        <Link
          to={isEdit && place ? `/places/${place.id}` : '/places'}
          className="inline-block text-base text-map-muted underline decoration-map-muted/40 underline-offset-4 transition-colors hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {t('form.back')}
        </Link>

        <header className="mt-4">
          <p className="text-base font-semibold uppercase tracking-[0.18em] text-mercedes-accent">
            Nortia
          </p>
          <h1 className="mt-2 text-title font-semibold leading-tight sm:text-headline">
            {isEdit ? t('form.editTitle') : t('form.newTitle')}
          </h1>
        </header>

        <div className="mt-6">
          <SavedPlaceForm
            mode={isEdit ? 'edit' : 'create'}
            place={place}
            categories={categories}
            initialCoordinates={
              place
                ? {
                    latitude: place.latitude,
                    longitude: place.longitude,
                  }
                : initialCoordinates
            }
            initialName={searchParams.get('name') ?? undefined}
            initialAddress={searchParams.get('address') ?? undefined}
            initialCategorySlug={searchParams.get('category') ?? undefined}
          />
        </div>
      </div>
    </main>
  )
}
