import { useEffect, useState } from 'react'
import {
  Bookmark,
  ChevronUp,
  LoaderCircle,
  MapPinned,
  Menu,
  Navigation,
  Route,
  X,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { INITIAL_CITY } from '@nortia/shared'
import { LocaleSwitcher } from '@nortia/shared/i18n'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../auth/AuthContext'
import { CreditsDialog } from './CreditsDialog'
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

const panelLinkClass =
  'inline-flex min-h-11 items-center rounded-xl px-1.5 text-[13px] font-medium text-map-muted transition-colors hover:bg-map-surface hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:px-2'

const panelActionClass =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-map-border bg-map-primary px-3 text-sm font-medium text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:px-3.5'

function useIsMobileViewport(): boolean {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(max-width: 639px)').matches
      : false,
  )

  useEffect(() => {
    const media = window.matchMedia('(max-width: 639px)')
    const update = () => setIsMobile(media.matches)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  return isMobile
}

export function MapPage() {
  const { t } = useTranslation(['map', 'places', 'routing', 'tracks'])
  const navigate = useNavigate()
  const { isGuest, isVerified } = useAuth()
  const { selectedPoint } = useMap()
  const [prompt, setPrompt] = useState<SavePromptMode | null>(null)
  const isMobile = useIsMobileViewport()
  const [panelOpen, setPanelOpen] = useState(false)
  const [creditsOpen, setCreditsOpen] = useState(false)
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
  const {
    open: plannerOpen,
    openPlanner,
    hasRoute,
    startNavigation,
    clear: clearRoute,
  } = useRoutePlanner()

  const showPanel = !isMobile || panelOpen

  const handleOpenPlanner = () => {
    setPanelOpen(false)
    if (filtersOpen) closeFilters()
    openPlanner()
  }

  const handleSave = () => {
    setPanelOpen(false)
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

      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-start p-3 sm:p-5">
        {showPanel ? (
          <section
            id="map-panel"
            className="pointer-events-auto w-full max-w-[540px] rounded-2xl border border-map-border bg-map-elevated/95 p-4 text-map-text shadow-panel backdrop-blur sm:p-5"
          >
            <AnnouncementBanner className="mb-3" />

            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pb-3 sm:flex-nowrap">
              <div className="flex min-w-0 flex-wrap items-center gap-x-0.5 sm:gap-x-1">
                <p className="hidden whitespace-nowrap text-xs font-semibold uppercase tracking-[0.16em] text-mercedes-accent sm:block">
                  {t('eyebrow')}
                </p>
                <nav aria-label={t('quickNav')} className="flex items-center">
                  <Link to="/places" className={panelLinkClass}>
                    {t('places:map.myPlaces')}
                  </Link>
                  <Link to="/tracks" className={panelLinkClass}>
                    {t('tracks:link')}
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setPanelOpen(false)
                      setCreditsOpen(true)
                    }}
                    className={panelLinkClass}
                  >
                    {t('credits')}
                  </button>
                </nav>
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                {isMobile ? (
                  <button
                    type="button"
                    onClick={() => setPanelOpen(false)}
                    aria-label={t('panelClose')}
                    aria-controls="map-panel"
                    aria-expanded="true"
                    title={t('panelClose')}
                    className="grid size-11 place-items-center rounded-xl text-map-muted transition-colors hover:bg-map-surface hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    <ChevronUp aria-hidden="true" size={19} />
                  </button>
                ) : null}
                <LocaleSwitcher />
                <NotificationBell />
              </div>
            </div>

          <div className="pb-4">
            <h1 className="text-balance text-[1.375rem] font-bold leading-7 tracking-[-0.015em] text-map-text">
              {t('title')}
            </h1>
            <p className="mt-1 text-sm leading-5 text-map-muted">
              {t('subtitle', {
                city: INITIAL_CITY.name,
                state: INITIAL_CITY.state,
              })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 pb-4 sm:gap-2.5">
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-mercedes-accent px-3.5 text-sm font-semibold text-accent-contrast shadow-sm transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:px-4"
            >
              <Bookmark aria-hidden="true" size={18} />
              {t('savePlace')}
            </button>

            <button
              type="button"
              onClick={() => {
                setPanelOpen(false)
                openFilters()
              }}
              aria-expanded={filtersOpen}
              aria-label={t('poiOpenFilters')}
              className={panelActionClass}
            >
              <MapPinned
                aria-hidden="true"
                size={18}
                className="text-map-muted"
              />
              <span>{t('poiButton')}</span>
              {loading ? (
                <LoaderCircle
                  aria-hidden="true"
                  size={16}
                  className={profile === 'low' ? '' : 'animate-spin'}
                />
              ) : count > 0 ? (
                <span className="inline-flex items-center justify-center rounded-full bg-mercedes-accent px-2 py-0.5 text-[11px] font-bold leading-none text-accent-contrast">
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
              className={panelActionClass}
            >
              <Route aria-hidden="true" size={18} className="text-map-muted" />
              <span>{t('routing:openPlanner')}</span>
            </button>

            <SyncIndicator />
          </div>

          <div className="border-t border-map-border/70 pt-2.5">
            <AuthMenu />
          </div>

          <OfflineBanner inline />
        </section>
        ) : (
          <button
            type="button"
            onClick={() => setPanelOpen(true)}
            aria-controls="map-panel"
            aria-expanded="false"
            className="pointer-events-auto inline-flex min-h-11 items-center gap-2 rounded-full border border-map-border bg-map-elevated/95 px-4 text-sm font-semibold text-map-text shadow-panel backdrop-blur transition-colors hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <Menu
              aria-hidden="true"
              size={18}
              className="text-mercedes-accent"
            />
            <span>{t('panelOpen')}</span>
          </button>
        )}
      </div>

      <MapControls compact={isMobile && !panelOpen} />
      <SelectionCard />
      <POICard onSave={handleSave} />

      {hasRoute && !plannerOpen && !filtersOpen ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 z-30 flex justify-center px-4">
          <div className="pointer-events-auto flex w-full max-w-md items-center gap-2 rounded-2xl border border-map-border bg-map-elevated/95 p-2 text-map-text shadow-panel backdrop-blur">
            <button
              type="button"
              onClick={startNavigation}
              className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-mercedes-accent px-4 text-sm font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <Navigation aria-hidden="true" size={18} />
              {t('routing:startNavigation')}
            </button>
            <button
              type="button"
              onClick={clearRoute}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-danger/50 px-3 text-sm font-semibold text-danger transition-colors hover:bg-danger/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <X aria-hidden="true" size={18} />
              {t('routing:cancelRoute')}
            </button>
          </div>
        </div>
      ) : null}

      {filtersOpen ? <POIFiltersPanel /> : null}
      {plannerOpen ? <RoutePlanner /> : null}
      {prompt ? <SavePlacePrompt mode={prompt} onClose={() => setPrompt(null)} /> : null}
      {creditsOpen ? (
        <CreditsDialog onClose={() => setCreditsOpen(false)} />
      ) : null}
    </main>
  )
}
