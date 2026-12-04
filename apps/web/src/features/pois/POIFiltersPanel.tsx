import { useEffect, useRef } from 'react'
import { LoaderCircle, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocale } from '@nortia/shared/i18n'
import { categoryName } from './categories'
import { getPOIIcon } from './icons'
import { usePOI } from './POIContext'

export function POIFiltersPanel() {
  const { t } = useTranslation('map')
  const { locale } = useLocale()
  const {
    categories,
    activeLayers,
    toggleLayer,
    clearFilters,
    resetFilters,
    count,
    loading,
    error,
    retry,
    zoomTooFar,
    profile,
    closeFilters,
  } = usePOI()
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    closeRef.current?.focus()

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeFilters()
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [closeFilters])

  const status = error
    ? t('poiFiltersError')
    : zoomTooFar
      ? t('poiFiltersZoom')
      : activeLayers.length === 0
        ? t('poiFiltersEmpty')
        : loading
          ? t('poiFiltersLoading')
          : count === 0
            ? t('poiFiltersNoResults')
            : t('poiCount', { count })

  return (
    <div
      className="fixed inset-0 z-40 bg-map-ink/80 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeFilters()
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="poi-filters-title"
        className="absolute inset-x-0 bottom-0 flex max-h-[82dvh] flex-col rounded-t-2xl border border-map-border bg-map-elevated text-map-text shadow-panel sm:inset-y-0 sm:right-auto sm:w-[24rem] sm:max-h-none sm:rounded-none sm:border-y-0 sm:border-l-0"
      >
        <header className="flex items-start justify-between gap-4 border-b border-map-border/70 p-5">
          <div>
            <h2
              id="poi-filters-title"
              className="text-title font-semibold leading-tight"
            >
              {t('poiFiltersTitle')}
            </h2>
            <p className="mt-1 text-base leading-snug text-map-muted">
              {t('poiFiltersSubtitle')}
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={closeFilters}
            aria-label={t('poiFiltersClose')}
            title={t('poiFiltersClose')}
            className="grid size-11 shrink-0 place-items-center rounded-lg border border-map-border text-map-muted transition-colors hover:border-mercedes-blue-gray hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <X aria-hidden="true" size={20} />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-3">
          <div
            role="group"
            aria-label={t('poiFiltersCategories')}
            className="grid gap-1"
          >
            {categories.map((category) => {
              const Icon = getPOIIcon(category.icon)
              const checked = activeLayers.includes(category.slug)

              return (
                <label
                  key={category.slug}
                  className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-3 transition-colors hover:bg-map-surface focus-within:bg-map-surface"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleLayer(category.slug)}
                    className="size-6 shrink-0 accent-mercedes-accent"
                  />
                  <Icon
                    aria-hidden="true"
                    size={22}
                    className={checked ? 'text-mercedes-accent' : 'text-map-muted'}
                  />
                  <span
                    className={`text-base font-medium ${
                      checked ? 'text-map-text' : 'text-map-muted'
                    }`}
                  >
                    {categoryName(category, locale)}
                  </span>
                </label>
              )
            })}
          </div>
        </div>

        <footer className="border-t border-map-border/70 p-4">
          <p
            role="status"
            className="flex min-h-6 items-center gap-2 text-base leading-snug text-map-muted"
          >
            {loading ? (
              <LoaderCircle
                aria-hidden="true"
                size={18}
                className={profile === 'low' ? '' : 'animate-spin'}
              />
            ) : null}
            <span>{status}</span>
          </p>

          {error ? (
            <button
              type="button"
              onClick={retry}
              className="mt-2 min-h-11 rounded-lg border border-map-border px-4 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              {t('poiFiltersRetry')}
            </button>
          ) : null}

          <button
            type="button"
            onClick={closeFilters}
            className="mt-3 min-h-12 w-full rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {t('poiFiltersViewMap')}
          </button>

          <button
            type="button"
            onClick={activeLayers.length ? clearFilters : resetFilters}
            className="mt-1 min-h-12 w-full text-base font-medium text-map-muted underline decoration-map-muted/40 underline-offset-4 transition-colors hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {activeLayers.length
              ? t('poiFiltersClear')
              : t('poiFiltersSuggested')}
          </button>
        </footer>
      </section>
    </div>
  )
}
