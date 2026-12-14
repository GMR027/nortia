import { Bookmark, MapPin, Navigation, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocale } from '@nortia/shared/i18n'
import { categoryName } from './categories'
import { poiAddress, poiName } from './format'
import { getPOIIcon } from './icons'
import { usePOI } from './POIContext'
import { useRoutePlanner } from '../routing/RoutePlannerContext'

export function POICard({ onSave }: { onSave: () => void }) {
  const { t } = useTranslation('map')
  const { locale } = useLocale()
  const { selectedPOI, setSelectedPOI, categories, profile } = usePOI()
  const { openRouteTo } = useRoutePlanner()

  if (!selectedPOI) return null

  const category = categories.find((item) => item.slug === selectedPOI.category)
  const Icon = getPOIIcon(category?.icon ?? 'map-pin')
  const name =
    poiName(selectedPOI) ??
    t('poiUnnamed', {
      category: category
        ? categoryName(category, locale)
        : t('poiCategoryFallback'),
    })
  const address = poiAddress(selectedPOI)

  return (
    <section
      aria-labelledby="poi-card-title"
      className={`absolute bottom-36 left-1/2 z-30 w-[min(24rem,calc(100%-1.5rem))] -translate-x-1/2 rounded-2xl border border-map-border bg-map-elevated/97 p-4 text-map-text shadow-panel backdrop-blur ${
        profile === 'low' ? '' : 'transition-transform'
      }`}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="grid size-12 shrink-0 place-items-center rounded-xl bg-mercedes-accent text-accent-contrast"
        >
          <Icon size={24} strokeWidth={2.2} />
        </span>

        <div className="min-w-0 flex-1">
          <h2
            id="poi-card-title"
            className="text-title font-semibold leading-tight"
          >
            {name}
          </h2>
          {category ? (
            <p className="mt-1 inline-flex rounded-md border border-map-border px-2 py-0.5 text-base text-map-muted">
              {categoryName(category, locale)}
            </p>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => setSelectedPOI(null)}
          aria-label={t('poiClose')}
          title={t('poiClose')}
          className="grid size-11 shrink-0 place-items-center rounded-lg border border-map-border text-map-muted transition-colors hover:border-mercedes-blue-gray hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <X aria-hidden="true" size={20} />
        </button>
      </div>

      <p className="mt-3 flex items-start gap-2 text-base leading-snug text-map-muted">
        <MapPin aria-hidden="true" size={18} className="mt-0.5 shrink-0" />
        <span>{address ?? t('poiAddressUnavailable')}</span>
      </p>

      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => {
            openRouteTo({
              id: selectedPOI.id,
              label: name,
              ...(address ? { detail: address } : {}),
              lat: selectedPOI.latitude,
              lng: selectedPOI.longitude,
            })
            setSelectedPOI(null)
          }}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-mercedes-accent px-4 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <Navigation aria-hidden="true" size={19} />
          {t('poiRoute')}
        </button>
        <button
          type="button"
          onClick={onSave}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-map-border bg-map-primary px-4 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <Bookmark aria-hidden="true" size={19} />
          {t('poiSave')}
        </button>
      </div>

      <p className="mt-3 text-center text-sm leading-snug text-map-muted">
        {t('poiSource')}
      </p>
    </section>
  )
}
