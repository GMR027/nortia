import { useState } from 'react'
import { LoaderCircle, MapPinned, Navigation, Route } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { INITIAL_CITY } from '@nortia/shared'
import { LocaleSwitcher } from '@nortia/shared/i18n'
import { useTranslation } from 'react-i18next'
import { Attribution } from '../../components/Attribution'
import { useAuth } from '../auth/AuthContext'
import { OfflineBanner } from '../offline/OfflineBanner'
import { SyncIndicator } from '../sync/SyncIndicator'
import { NotificationBell } from '../notifications/NotificationBell'
import { AnnouncementBanner } from '../announcements/AnnouncementBanner'
import { SavedPlacesLayer } from '../places/SavedPlacesLayer'
import { POICard } from '../pois/POICard'
import { POIFiltersPanel } from '../pois/POIFiltersPanel'
import { POILayer } from '../pois/POILayer'
import { usePOI } from '../pois/POIContext'
import { poiAddress, poiName } from '../pois/format'
import { RouteLayer } from '../routing/RouteLayer'
import { RoutePlanner } from '../routing/RoutePlanner'
import { useRoutePlanner } from '../routing/RoutePlannerContext'
import { AuthMenu } from './AuthMenu'
import { MapControls } from './MapControls'
import { useMap } from './MapContext'
import { MapView } from './MapView'
import { SavePlacePrompt, type SavePromptMode } from './SavePlacePrompt'

function SelectionCard() {
  const { t } = useTranslation('map')
  const { selectedPoint, setSelectedPoint } = useMap()
  const { openRouteTo } = useRoutePlanner()

  if (!selectedPoint) return null

  return (
    <div
      role="status"
      className="absolute bottom-36 left-1/2 z-30 w-[min(22rem,calc(100%-1.5rem))] -translate-x-1/2 rounded-xl border border-map-border bg-map-primary-strong/95 p-3 text-map-text shadow-panel backdrop-blur"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-base font-semibold">{t('selectionTitle')}</p>
          <p className="mt-1 text-base text-map-muted">
            {t('selectionCoordinates', {
              lat: selectedPoint.latitude.toFixed(5),
              lng: selectedPoint.longitude.toFixed(5),
            })}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSelectedPoint(null)}
          className="min-h-10 shrink-0 rounded-lg px-2 text-base text-map-muted underline decoration-map-muted/40 underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {t('selectionClose')}
        </button>
      </div>
      <button
        type="button"
        onClick={() => {
          openRouteTo({
            id: `map-${selectedPoint.latitude.toFixed(5)}-${selectedPoint.longitude.toFixed(5)}`,
            label: t('selectionTitle'),
            detail: t('selectionCoordinates', {
              lat: selectedPoint.latitude.toFixed(5),
              lng: selectedPoint.longitude.toFixed(5),
            }),
            lat: selectedPoint.latitude,
            lng: selectedPoint.longitude,
          })
          setSelectedPoint(null)
        }}
        className="mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <Navigation aria-hidden="true" size={19} />
        {t('poiRoute')}
      </button>
    </div>
  )
}

export function MapPage() {
  const { t } = useTranslation(['map', 'places', 'routing', 'tracks'])
  const navigate = useNavigate()
  const { isGuest, isVerified } = useAuth()
  const { selectedPoint } = useMap()
  const [prompt, setPrompt] = useState<SavePromptMode | null>(null)
  const {
    count,
    loading,
    error,
    filtersOpen,
    openFilters,
    closeFilters,
    profile,
    selectedPOI,
  } = usePOI()
  const { open: plannerOpen, openPlanner } = useRoutePlanner()

  const handleOpenPlanner = () => {
    if (filtersOpen) closeFilters()
    openPlanner()
  }

  const handleSave = () => {
    if (isGuest) {
      setPrompt('guest')
      return
    }

    if (!isVerified) {
      setPrompt('verify')
      return
    }

    const params = new URLSearchParams()

    if (selectedPOI) {
      params.set('lat', selectedPOI.latitude.toFixed(6))
      params.set('lng', selectedPOI.longitude.toFixed(6))
      params.set('category', selectedPOI.category)
      const name = poiName(selectedPOI)
      if (name) params.set('name', name)
      const address = poiAddress(selectedPOI)
      if (address) params.set('address', address)
    } else if (selectedPoint) {
      params.set('lat', selectedPoint.latitude.toFixed(6))
      params.set('lng', selectedPoint.longitude.toFixed(6))
    }

    const query = params.toString()
    navigate(query ? `/places/new?${query}` : '/places/new')
  }

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-map-surface text-map-text">
      <MapView />
      <POILayer />
      <SavedPlacesLayer />
      <RouteLayer />

      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-center p-4 sm:justify-start sm:p-6">
        <section className="pointer-events-auto w-full max-w-lg rounded-2xl border border-map-border bg-map-elevated/95 px-5 py-4 shadow-panel backdrop-blur">
          <AnnouncementBanner className="mb-3" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-base font-semibold uppercase tracking-[0.22em] text-mercedes-accent">
              <span className="sm:hidden">Nortia</span>
              <span className="hidden sm:inline">{t('eyebrow')}</span>
            </p>
            <div className="flex items-center gap-1.5">
              <Link
                to="/places"
                className="inline-flex min-h-11 items-center px-1.5 text-base font-semibold text-mercedes-accent underline decoration-mercedes-accent/40 underline-offset-4 transition-colors hover:decoration-mercedes-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                {t('places:map.myPlaces')}
              </Link>
              <Link
                to="/tracks"
                className="inline-flex min-h-11 items-center px-1.5 text-base font-semibold text-mercedes-accent underline decoration-mercedes-accent/40 underline-offset-4 transition-colors hover:decoration-mercedes-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                {t('tracks:link')}
              </Link>
              <LocaleSwitcher />
            </div>
          </div>

          <h1 className="mt-3 text-balance text-title font-semibold leading-tight sm:text-headline">
            {t('title')}
          </h1>
          <p className="mt-2 text-body leading-relaxed text-map-muted">
            {t('subtitle', {
              city: INITIAL_CITY.name,
              state: INITIAL_CITY.state,
            })}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-map-border/70 pt-4">
            <button
              type="button"
              onClick={handleSave}
              className="min-h-12 rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              {t('savePlace')}
            </button>

            <button
              type="button"
              onClick={openFilters}
              aria-expanded={filtersOpen}
              aria-label={t('poiOpenFilters')}
              className="inline-flex min-h-12 items-center gap-2 rounded-lg border border-map-border bg-map-primary px-4 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <MapPinned aria-hidden="true" size={20} />
              <span>{t('poiButton')}</span>
              {loading ? (
                <LoaderCircle
                  aria-hidden="true"
                  size={16}
                  className={profile === 'low' ? '' : 'animate-spin'}
                />
              ) : count > 0 ? (
                <span className="rounded-full bg-mercedes-accent px-2 py-0.5 text-sm font-semibold text-accent-contrast">
                  {count}
                </span>
              ) : error ? (
                <span
                  aria-hidden="true"
                  className="size-2 rounded-full bg-warning"
                />
              ) : null}
            </button>

            <button
              type="button"
              onClick={handleOpenPlanner}
              aria-expanded={plannerOpen}
              className="inline-flex min-h-12 items-center gap-2 rounded-lg border border-map-border bg-map-primary px-4 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <Route aria-hidden="true" size={20} />
              <span>{t('routing:openPlanner')}</span>
            </button>

            <div className="ml-auto flex items-center gap-2">
              <SyncIndicator />
              <AuthMenu />
              <NotificationBell />
            </div>
          </div>

          <OfflineBanner inline />
        </section>
      </div>

      <MapControls />
      <SelectionCard />
      <POICard onSave={handleSave} />

      <Attribution />

      {filtersOpen ? <POIFiltersPanel /> : null}
      {plannerOpen ? <RoutePlanner /> : null}
      {prompt ? <SavePlacePrompt mode={prompt} onClose={() => setPrompt(null)} /> : null}
    </main>
  )
}
