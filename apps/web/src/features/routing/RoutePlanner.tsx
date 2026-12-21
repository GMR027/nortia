import { useEffect, useRef } from 'react'
import {
  LoaderCircle,
  LocateFixed,
  MapPin,
  Navigation,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { MAX_ROUTE_POINTS } from './constants'
import { PlaceAutocomplete } from './PlaceAutocomplete'
import { RouteAlternatives } from './RouteAlternatives'
import { RoutePreferences } from './RoutePreferences'
import { RouteSummary } from './RouteSummary'
import { RouteTrackPicker } from './RouteTrackPicker'
import { TravelModeSelector } from './TravelModeSelector'
import { useRoutePlanner } from './RoutePlannerContext'

export function RoutePlanner() {
  const { t } = useTranslation('routing')
  const {
    open,
    closePlanner,
    slots,
    addStop,
    removeStop,
    setStopQuery,
    selectStop,
    locateStop,
    mode,
    setMode,
    avoidTolls,
    setAvoidTolls,
    avoidHighways,
    setAvoidHighways,
    keepOrder,
    setKeepOrder,
    pickingStopId,
    pickOnMap,
    cancelPicking,
    calculate,
    startNavigation,
    clear,
    candidates,
    selectedIndex,
    selectCandidate,
    status,
    error,
    optimized,
    canCalculate,
    locatingOriginId,
    vehicleProfile,
    truckConfigured,
    ebikeWarning,
  } = useRoutePlanner()
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return

    closeRef.current?.focus()

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return

      if (pickingStopId) {
        cancelPicking()
      } else {
        closePlanner()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [cancelPicking, closePlanner, open, pickingStopId])

  const labels = new Map<string, string>()
  let stopNumber = 0

  for (const slot of slots) {
    if (slot.role === 'origin') {
      labels.set(slot.id, t('origin'))
    } else if (slot.role === 'destination') {
      labels.set(slot.id, t('destination'))
    } else {
      stopNumber += 1
      labels.set(slot.id, t('stop', { number: stopNumber }))
    }
  }

  if (pickingStopId) {
    const pickLabel = labels.get(pickingStopId) ?? t('origin')

    return (
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-30 flex justify-center px-4">
        <div
          role="status"
          className="pointer-events-auto flex max-w-lg items-center gap-3 rounded-xl border border-map-border bg-map-elevated/95 px-4 py-3 text-map-text shadow-panel"
        >
          <MapPin
            aria-hidden="true"
            size={20}
            className="shrink-0 text-mercedes-accent"
          />
          <p className="text-base leading-snug">
            {t('pickOnMapHint', { label: pickLabel })}
          </p>
          <button
            type="button"
            onClick={cancelPicking}
            className="min-h-11 shrink-0 rounded-lg px-2 text-base font-semibold text-mercedes-accent underline decoration-mercedes-accent/40 underline-offset-4 transition-colors hover:decoration-mercedes-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {t('cancel')}
          </button>
        </div>
      </div>
    )
  }

  if (!open) return null

  const selectedCandidate = candidates[selectedIndex] ?? candidates[0]
  const hasAlternatives = candidates.length > 1
  const calculateLabel =
    status === 'loading'
      ? t('calculating')
      : candidates.length > 0
        ? t('recalculate')
        : t('calculate')

  return (
    <div
      className="fixed inset-0 z-40 bg-map-ink/40"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closePlanner()
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="route-planner-title"
        className="absolute inset-x-0 bottom-0 flex max-h-[88dvh] flex-col rounded-t-2xl border border-map-border bg-map-elevated text-map-text shadow-panel sm:inset-y-0 sm:left-auto sm:right-0 sm:w-[26rem] sm:max-h-none sm:rounded-none sm:border-y-0 sm:border-r-0"
      >
        <header className="flex items-start justify-between gap-4 border-b border-map-border/70 p-5">
          <div>
            <h2
              id="route-planner-title"
              className="text-title font-semibold leading-tight"
            >
              {t('title')}
            </h2>
            <p className="mt-1 text-base leading-snug text-map-muted">
              {t('subtitle')}
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={closePlanner}
            aria-label={t('close')}
            title={t('close')}
            className="grid size-11 shrink-0 place-items-center rounded-lg border border-map-border text-map-muted transition-colors hover:border-mercedes-blue-gray hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <X aria-hidden="true" size={20} />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-5">
          <div className="grid gap-3">
            {slots.map((slot) => {
              const label = labels.get(slot.id) ?? t('origin')
              const placeholder =
                slot.role === 'origin'
                  ? t('originPlaceholder')
                  : slot.role === 'destination'
                    ? t('destinationPlaceholder')
                    : t('stopPlaceholder')

              return (
                <div key={slot.id} className="flex items-end gap-2">
                  <div className="min-w-0 flex-1">
                    <PlaceAutocomplete
                      id={`route-stop-${slot.id}`}
                      label={label}
                      placeholder={placeholder}
                      query={slot.query}
                      value={slot.point}
                      onQueryChange={(query) => setStopQuery(slot.id, query)}
                      onSelect={(point) => selectStop(slot.id, point)}
                      autoFocus={slot.role === 'origin'}
                      busy={slot.id === locatingOriginId}
                      busyLabel={t('locating')}
                    />
                  </div>

                  {slot.role === 'origin' ? (
                    <button
                      type="button"
                      onClick={() => locateStop(slot.id)}
                      aria-label={t('useMyLocation')}
                      aria-busy={slot.id === locatingOriginId || undefined}
                      title={t('useMyLocation')}
                      className="mb-0.5 grid size-12 shrink-0 place-items-center rounded-lg border border-map-border text-map-muted transition-colors hover:border-mercedes-blue-gray hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                    >
                      {slot.id === locatingOriginId ? (
                        <LoaderCircle
                          aria-hidden="true"
                          size={18}
                          className="animate-spin"
                        />
                      ) : (
                        <LocateFixed aria-hidden="true" size={18} />
                      )}
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => pickOnMap(slot.id)}
                    aria-label={t('pickOnMapAria', { label })}
                    title={t('pickOnMapAria', { label })}
                    className="mb-0.5 grid size-12 shrink-0 place-items-center rounded-lg border border-map-border text-map-muted transition-colors hover:border-mercedes-blue-gray hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    <MapPin aria-hidden="true" size={18} />
                  </button>

                  {slot.role === 'stop' ? (
                    <button
                      type="button"
                      onClick={() => removeStop(slot.id)}
                      aria-label={t('removeStop')}
                      title={t('removeStop')}
                      className="mb-0.5 grid size-12 shrink-0 place-items-center rounded-lg border border-map-border text-map-muted transition-colors hover:border-danger hover:text-danger focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                    >
                      <X aria-hidden="true" size={18} />
                    </button>
                  ) : null}
                </div>
              )
            })}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={addStop}
              disabled={slots.length >= MAX_ROUTE_POINTS}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-map-border px-3 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus aria-hidden="true" size={18} />
              {t('addStop')}
            </button>
            <span className="text-sm text-map-muted">
              {t('stopsCount', { count: slots.length })}
            </span>
          </div>

          {slots.length >= MAX_ROUTE_POINTS ? (
            <p className="mt-1 text-sm leading-snug text-map-muted">
              {t('maxStops')}
            </p>
          ) : null}

          <RouteTrackPicker />

          <div className="mt-5">
            <TravelModeSelector value={mode} onChange={setMode} />
          </div>

          {mode === 'truck' ? (
            <div className="mt-2 rounded-lg border border-map-border bg-map-primary p-3">
              <p className="text-sm leading-snug text-map-muted">
                {truckConfigured
                  ? t('truckProfileActive')
                  : t('truckProfileMissing')}
              </p>
              <Link
                to="/settings/vehicle?mode=truck"
                className="mt-1 inline-block min-h-11 py-2 text-sm font-semibold text-mercedes-accent underline decoration-mercedes-accent/40 underline-offset-4 transition-colors hover:decoration-mercedes-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                {t('configureVehicle')}
              </Link>
            </div>
          ) : null}

          <div className="mt-4">
            <RoutePreferences
              mode={mode}
              avoidTolls={avoidTolls}
              onAvoidTollsChange={setAvoidTolls}
              avoidHighways={avoidHighways}
              onAvoidHighwaysChange={setAvoidHighways}
              showKeepOrder={slots.length >= 3 && mode !== 'truck'}
              keepOrder={keepOrder}
              onKeepOrderChange={setKeepOrder}
            />
          </div>

          {mode === 'truck' && slots.length >= 3 ? (
            <p className="mt-1 px-1 text-sm leading-snug text-map-muted">
              {t('truckKeepOrderHint')}
            </p>
          ) : null}

          {error ? (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-danger/50 bg-danger/10 p-3"
            >
              <p className="text-base leading-snug text-danger">{t(error)}</p>
              <button
                type="button"
                onClick={calculate}
                className="mt-2 min-h-11 rounded-lg border border-danger/50 px-3 text-base font-semibold text-danger transition-colors hover:bg-danger/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                {t('retry')}
              </button>
            </div>
          ) : null}

          {selectedCandidate ? (
            <div className="mt-5 grid gap-3">
              <RouteAlternatives
                candidates={candidates}
                selectedIndex={selectedIndex}
                onSelect={selectCandidate}
              />
              <div
                id="route-summary-panel"
                role={hasAlternatives ? 'tabpanel' : undefined}
                aria-labelledby={
                  hasAlternatives ? `route-tab-${selectedIndex}` : undefined
                }
              >
                <RouteSummary
                  candidate={selectedCandidate}
                  mode={mode}
                  optimized={optimized}
                />
              </div>

              {mode === 'ebike' && ebikeWarning ? (
                <div
                  role="status"
                  className="rounded-lg border border-warning/50 bg-warning/10 p-3"
                >
                  <p className="text-base leading-snug text-warning">
                    {ebikeWarning === 'missing'
                      ? t('ebikeRangeMissing')
                      : t('ebikeRangeExceeded', {
                          range: vehicleProfile.ebike?.rangeKm ?? 0,
                        })}
                  </p>
                  <Link
                    to="/settings/vehicle?mode=ebike"
                    className="mt-1 inline-block min-h-11 py-2 text-sm font-semibold text-mercedes-accent underline decoration-mercedes-accent/40 underline-offset-4 transition-colors hover:decoration-mercedes-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    {t('configureRange')}
                  </Link>
                </div>
              ) : null}

              <button
                type="button"
                onClick={clear}
                className="min-h-11 self-start rounded-lg px-1 text-base font-semibold text-map-muted underline decoration-map-muted/40 underline-offset-4 transition-colors hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                {t('clear')}
              </button>
            </div>
          ) : !error ? (
            <div className="mt-5 rounded-xl border border-dashed border-map-border p-4">
              <p className="text-base font-semibold text-map-text">
                {t('emptyTitle')}
              </p>
              <p className="mt-1 text-sm leading-snug text-map-muted">
                {t('emptyBody')}
              </p>
            </div>
          ) : null}
        </div>

        <footer className="border-t border-map-border/70 p-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={selectedCandidate ? startNavigation : calculate}
              disabled={
                selectedCandidate
                  ? status === 'loading'
                  : !canCalculate || status === 'loading'
              }
              className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60"
            >
              {selectedCandidate ? (
                <Navigation aria-hidden="true" size={20} />
              ) : status === 'loading' ? (
                <LoaderCircle
                  aria-hidden="true"
                  size={18}
                  className="animate-spin"
                />
              ) : null}
              {selectedCandidate
                ? t('startNavigation')
                : status === 'loading'
                  ? t('calculating')
                  : calculateLabel}
            </button>
            {selectedCandidate ? (
              <button
                type="button"
                onClick={calculate}
                disabled={!canCalculate || status === 'loading'}
                aria-label={t('recalculate')}
                title={t('recalculate')}
                className="grid size-12 shrink-0 place-items-center rounded-lg border border-map-border bg-map-primary text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60"
              >
                {status === 'loading' ? (
                  <LoaderCircle
                    aria-hidden="true"
                    size={18}
                    className="animate-spin"
                  />
                ) : (
                  <RefreshCw aria-hidden="true" size={18} />
                )}
              </button>
            ) : null}
          </div>
        </footer>
      </section>
    </div>
  )
}
