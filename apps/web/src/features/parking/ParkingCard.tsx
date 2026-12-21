import { useState } from 'react'
import {
  Car,
  Footprints,
  LocateFixed,
  SquareParking,
  Trash2,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocale } from '@nortia/shared/i18n'
import { useMap } from '../map/MapContext'
import type { MapUserPosition } from '../map/useMapArea'
import { distanceMeters } from '../navigation/geo'
import { ConfirmDialog } from '../places/ConfirmDialog'
import { formatDistance } from '../routing/format'
import { useRoutePlanner } from '../routing/RoutePlannerContext'
import { useParking } from './ParkingContext'

type ParkingCardProps = {
  userPosition: MapUserPosition | null
}

const secondaryActionClass =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-map-border bg-map-primary px-3 text-sm font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50'

export function ParkingCard({ userPosition }: ParkingCardProps) {
  const { t } = useTranslation('map')
  const { locale } = useLocale()
  const { parking, clearParking } = useParking()
  const { openRouteTo } = useRoutePlanner()
  const { map } = useMap()
  const [confirmOpen, setConfirmOpen] = useState(false)

  if (!parking) return null

  const savedTime = new Intl.DateTimeFormat(
    locale === 'en' ? 'en-US' : 'es-MX',
    { hour: '2-digit', minute: '2-digit' },
  ).format(new Date(parking.createdAt))

  const distance = userPosition
    ? distanceMeters(
        { lat: userPosition.lat, lng: userPosition.lng },
        { lat: parking.latitude, lng: parking.longitude },
      )
    : null
  const formattedDistance = distance !== null ? formatDistance(distance) : null
  const distanceText = formattedDistance
    ? t('parkingDistance', {
        distance: `${formattedDistance.value} ${
          formattedDistance.unit === 'm' ? t('parkingUnitM') : t('parkingUnitKm')
        }`,
      })
    : t('parkingDistanceUnknown')

  const openParkingRoute = (mode: 'walk' | 'car') => {
    openRouteTo(
      {
        id: 'parking',
        label: t('parkingRouteDestination'),
        detail: `${parking.latitude.toFixed(5)}, ${parking.longitude.toFixed(5)}`,
        lat: parking.latitude,
        lng: parking.longitude,
      },
      { mode },
    )
  }

  const centerOnParking = () => {
    if (!map) return
    map.easeTo({
      center: [parking.longitude, parking.latitude],
      zoom: Math.max(map.getZoom(), 16),
      duration: 650,
    })
  }

  return (
    <>
      <section
        aria-labelledby="parking-card-title"
        data-testid="parking-card"
        className="absolute bottom-36 left-1/2 z-30 w-[min(23rem,calc(100%-1.5rem))] -translate-x-1/2 rounded-2xl border border-mercedes-accent/50 bg-map-elevated/97 p-4 text-map-text shadow-panel backdrop-blur"
      >
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="grid size-12 shrink-0 place-items-center rounded-xl bg-mercedes-accent text-accent-contrast"
          >
            <SquareParking size={24} strokeWidth={2.2} />
          </span>

          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-mercedes-accent">
              {t('parkingEyebrow')}
            </p>
            <h2
              id="parking-card-title"
              className="text-title font-semibold leading-tight"
            >
              {t('parkingTitle')}
            </h2>
            <p className="mt-1 text-sm leading-snug text-map-muted">
              {t('parkingSavedAt', { time: savedTime })}
            </p>
          </div>
        </div>

        <p
          data-testid="parking-distance"
          className="mt-3 flex items-center gap-2 rounded-xl border border-map-border bg-map-primary px-3 py-2 text-sm font-semibold text-map-text"
        >
          <LocateFixed
            aria-hidden="true"
            size={18}
            className="shrink-0 text-mercedes-accent"
          />
          <span>{distanceText}</span>
        </p>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => openParkingRoute('walk')}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-mercedes-accent px-3 text-sm font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <Footprints aria-hidden="true" size={18} />
            {t('parkingRouteWalk')}
          </button>
          <button
            type="button"
            onClick={() => openParkingRoute('car')}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-mercedes-accent px-3 text-sm font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <Car aria-hidden="true" size={18} />
            {t('parkingRouteCar')}
          </button>
        </div>

        <div className="mt-2 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={centerOnParking}
            disabled={!map}
            className={secondaryActionClass}
          >
            <LocateFixed aria-hidden="true" size={17} />
            {t('parkingCenter')}
          </button>
          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-danger/50 px-3 text-sm font-semibold text-danger transition-colors hover:bg-danger/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <Trash2 aria-hidden="true" size={17} />
            {t('parkingRemove')}
          </button>
        </div>
      </section>

      {confirmOpen ? (
        <ConfirmDialog
          title={t('parkingRemoveTitle')}
          body={t('parkingRemoveBody')}
          confirmLabel={t('parkingRemoveConfirm')}
          cancelLabel={t('common:cancel')}
          onConfirm={() => {
            clearParking()
            setConfirmOpen(false)
          }}
          onClose={() => setConfirmOpen(false)}
        />
      ) : null}
    </>
  )
}
