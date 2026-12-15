import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { BatteryCharging, Car, Info, Truck } from 'lucide-react'
import type { ActiveTravelMode } from '@nortia/shared'
import { FormAlert } from '../auth/FormAlert'
import { BrandLogo } from '../../components/BrandLogo'
import { TravelModeSelector } from '../routing/TravelModeSelector'
import { vehicleProfileSchema } from '../vehicle/schema'
import {
  parseTravelMode,
  readTravelMode,
  writeTravelMode,
} from '../vehicle/unit'
import {
  useUpdateVehicleProfile,
  useVehicleProfile,
} from '../vehicle/useVehicleProfile'

const primaryButtonClass =
  'min-h-12 rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

type FormState = {
  height: string
  weight: string
  width: string
  length: string
  range: string
}

const EMPTY_FORM: FormState = {
  height: '',
  weight: '',
  width: '',
  length: '',
  range: '',
}

const fieldClass =
  'mt-1 min-h-12 w-full rounded-lg border border-map-border bg-map-primary px-3 text-base text-map-text transition-colors placeholder:text-map-muted/70 focus:border-mercedes-accent focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'

function numberText(value: number | undefined): string {
  return value === undefined ? '' : String(value)
}

function readNumber(value: string): number | undefined {
  const trimmed = value.trim().replace(',', '.')
  if (!trimmed) return undefined

  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? parsed : Number.NaN
}

function NumberField({
  id,
  label,
  value,
  placeholder,
  help,
  disabled = false,
  onChange,
}: {
  id: string
  label: string
  value: string
  placeholder: string
  help: string
  disabled?: boolean
  onChange: (value: string) => void
}) {
  return (
    <div>
      <label htmlFor={id} className="text-base font-semibold text-map-text">
        {label}
      </label>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        aria-describedby={`${id}-help`}
        onChange={(event) => onChange(event.target.value)}
        className={`${fieldClass} disabled:cursor-not-allowed disabled:opacity-60`}
      />
      <p id={`${id}-help`} className="mt-1 text-sm leading-snug text-map-muted">
        {help}
      </p>
    </div>
  )
}

export function VehicleSettingsPage() {
  const { t } = useTranslation(['settings', 'auth'])
  const { profile, loading } = useVehicleProfile()
  const updateProfile = useUpdateVehicleProfile()
  const [searchParams, setSearchParams] = useSearchParams()
  const queryMode = parseTravelMode(searchParams.get('mode'))
  const [unit, setUnit] = useState<ActiveTravelMode>(
    () => queryMode ?? readTravelMode('truck'),
  )
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    if (!queryMode) return
    setUnit(queryMode)
    writeTravelMode(queryMode)
  }, [queryMode])

  useEffect(() => {
    setForm({
      height: numberText(profile.truck?.heightM),
      weight: numberText(profile.truck?.weightT),
      width: numberText(profile.truck?.widthM),
      length: numberText(profile.truck?.lengthM),
      range: numberText(profile.ebike?.rangeKm),
    })
  }, [profile])

  const handleUnitChange = (next: ActiveTravelMode) => {
    setUnit(next)
    writeTravelMode(next)
    setError(null)
    setNotice(null)
    setSearchParams(
      (current) => {
        const nextParams = new URLSearchParams(current)
        nextParams.set('mode', next)
        return nextParams
      },
      { replace: true },
    )
  }

  const update = (field: keyof FormState) => (value: string) => {
    setForm((current) => ({ ...current, [field]: value }))
  }

  const handleSave = async () => {
    setError(null)
    setNotice(null)

    const heightM = readNumber(form.height)
    const weightT = readNumber(form.weight)
    const widthM = readNumber(form.width)
    const lengthM = readNumber(form.length)
    const rangeKm = readNumber(form.range)

    const truck = {
      ...(heightM !== undefined ? { heightM } : {}),
      ...(weightT !== undefined ? { weightT } : {}),
      ...(widthM !== undefined ? { widthM } : {}),
      ...(lengthM !== undefined ? { lengthM } : {}),
    }

    const candidate =
      unit === 'truck'
        ? {
            ...(profile.ebike ? { ebike: profile.ebike } : {}),
            ...(Object.keys(truck).length > 0 ? { truck } : {}),
          }
        : {
            ...(profile.truck ? { truck: profile.truck } : {}),
            ...(rangeKm !== undefined ? { ebike: { rangeKm } } : {}),
          }

    const parsed = vehicleProfileSchema.safeParse(candidate)

    if (!parsed.success) {
      setError('settings:vehicleInvalid')
      return
    }

    try {
      await updateProfile.mutateAsync(parsed.data)
      setNotice('settings:vehicleSaved')
    } catch {
      setError('settings:vehicleSaveError')
    }
  }

  return (
    <main className="text-map-text">
      <div className="mx-auto w-full max-w-3xl">

        <header className="mt-4">
          <BrandLogo size={28} />
          <h1 className="mt-2 text-title font-semibold leading-tight sm:text-headline">
            {t('settings:vehicleTitle')}
          </h1>
          <p className="mt-2 text-body leading-relaxed text-map-muted">
            {t('settings:vehicleSubtitle')}
          </p>
        </header>

        <div className="mt-6 grid gap-5">
          {error ? <FormAlert message={t(error)} /> : null}
          {notice ? (
            <p
              role="status"
              className="rounded-xl border border-success/40 bg-success/10 px-4 py-3 text-base leading-snug text-success"
            >
              {t(notice)}
            </p>
          ) : null}

          <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
            <p className="text-base leading-relaxed text-map-muted">
              {t('settings:vehicleUnitBody')}
            </p>
            <div className="mt-4">
              <TravelModeSelector
                value={unit}
                onChange={handleUnitChange}
                legend={t('settings:vehicleUnitTitle')}
              />
            </div>
          </section>

          {unit === 'truck' ? (
            <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
              <div className="flex items-start gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-lg border border-map-border bg-map-primary text-mercedes-accent">
                  <Truck aria-hidden="true" size={22} />
                </span>
                <div>
                  <h2 className="text-title font-semibold leading-tight">
                    {t('settings:truckTitle')}
                  </h2>
                  <p className="mt-1 text-base leading-relaxed text-map-muted">
                    {t('settings:truckBody')}
                  </p>
                </div>
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <NumberField
                  id="truck-height"
                  label={t('settings:truckHeight')}
                  value={form.height}
                  placeholder="3.8"
                  help={t('settings:truckHint')}
                  disabled={loading}
                  onChange={update('height')}
                />
                <NumberField
                  id="truck-weight"
                  label={t('settings:truckWeight')}
                  value={form.weight}
                  placeholder="12"
                  help={t('settings:truckHint')}
                  disabled={loading}
                  onChange={update('weight')}
                />
                <NumberField
                  id="truck-width"
                  label={t('settings:truckWidth')}
                  value={form.width}
                  placeholder="2.4"
                  help={t('settings:truckHint')}
                  disabled={loading}
                  onChange={update('width')}
                />
                <NumberField
                  id="truck-length"
                  label={t('settings:truckLength')}
                  value={form.length}
                  placeholder="8"
                  help={t('settings:truckHint')}
                  disabled={loading}
                  onChange={update('length')}
                />
              </div>
            </section>
          ) : null}

          {unit === 'ebike' ? (
            <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
              <div className="flex items-start gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-lg border border-map-border bg-map-primary text-mercedes-accent">
                  <BatteryCharging aria-hidden="true" size={22} />
                </span>
                <div>
                  <h2 className="text-title font-semibold leading-tight">
                    {t('settings:ebikeTitle')}
                  </h2>
                </div>
              </div>

              <div className="mt-5 max-w-sm">
                <NumberField
                  id="ebike-range"
                  label={t('settings:ebikeRange')}
                  value={form.range}
                  placeholder="60"
                  help={t('settings:ebikeRangeHint')}
                  disabled={loading}
                  onChange={update('range')}
                />
              </div>
            </section>
          ) : null}

          {unit !== 'truck' && unit !== 'ebike' ? (
            <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
              <div className="flex items-start gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-lg border border-map-border bg-map-primary text-mercedes-accent">
                  <Car aria-hidden="true" size={22} />
                </span>
                <div>
                  <h2 className="text-title font-semibold leading-tight">
                    {t('settings:vehicleUnitNoneTitle')}
                  </h2>
                  <p className="mt-1 text-base leading-relaxed text-map-muted">
                    {t('settings:vehicleUnitNoneBody')}
                  </p>
                </div>
              </div>
            </section>
          ) : null}

          <section className="flex items-start gap-3 rounded-2xl border border-map-border bg-map-surface p-4">
            <Info
              aria-hidden="true"
              size={20}
              className="mt-0.5 shrink-0 text-mercedes-accent"
            />
            <div>
              <h2 className="text-base font-semibold text-map-text">
                {t('settings:trafficNoticeTitle')}
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-map-muted">
                {t('settings:trafficNoticeBody')}
              </p>
            </div>
          </section>

          {unit === 'truck' || unit === 'ebike' ? (
            <button
              type="button"
              className={primaryButtonClass}
              onClick={() => void handleSave()}
              disabled={loading || updateProfile.isPending}
            >
              {loading
                ? t('settings:vehicleLoading')
                : updateProfile.isPending
                  ? t('settings:savingVehicle')
                  : t('settings:saveVehicle')}
            </button>
          ) : null}
        </div>
      </div>
    </main>
  )
}
