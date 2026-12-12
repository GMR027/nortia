import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  BellRing,
  Clock,
  LoaderCircle,
  Smartphone,
  VolumeX,
} from 'lucide-react'
import { FormAlert } from '../auth/FormAlert'
import { useNotifications } from './NotificationsContext'
import { quietHoursActive } from './preferences'
import type { NotificationPreferences as Preferences } from './types'

const primaryButtonClass =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

const secondaryButtonClass =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-map-border bg-map-primary px-4 text-sm font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

type FormState = {
  notify_system: boolean
  notify_traffic: boolean
  notify_updates: boolean
  notify_social: boolean
  notify_promotions: boolean
  quiet_hours_enabled: boolean
  quiet_hours_start: string
  quiet_hours_end: string
}

const CATEGORY_ROWS: Array<{
  key: keyof Pick<
    FormState,
    | 'notify_system'
    | 'notify_traffic'
    | 'notify_updates'
    | 'notify_social'
    | 'notify_promotions'
  >
  category: string
}> = [
  { key: 'notify_system', category: 'system' },
  { key: 'notify_traffic', category: 'traffic' },
  { key: 'notify_updates', category: 'updates' },
  { key: 'notify_social', category: 'social' },
  { key: 'notify_promotions', category: 'promotions' },
]

function timeValue(value: string | null): string {
  return value ? value.slice(0, 5) : ''
}

function toForm(preferences: Preferences): FormState {
  return {
    notify_system: preferences.notify_system,
    notify_traffic: preferences.notify_traffic,
    notify_updates: preferences.notify_updates,
    notify_social: preferences.notify_social,
    notify_promotions: preferences.notify_promotions,
    quiet_hours_enabled: preferences.quiet_hours_enabled,
    quiet_hours_start: timeValue(preferences.quiet_hours_start),
    quiet_hours_end: timeValue(preferences.quiet_hours_end),
  }
}

function ToggleRow({
  label,
  body,
  checked,
  onChange,
  disabled = false,
}: {
  label: string
  body: string
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
}) {
  return (
    <label className="flex min-h-12 cursor-pointer items-start justify-between gap-4 py-2">
      <span>
        <span className="block text-base font-semibold text-map-text">
          {label}
        </span>
        <span className="mt-0.5 block text-sm leading-snug text-map-muted">
          {body}
        </span>
      </span>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-1 size-6 shrink-0 accent-mercedes-accent"
      />
    </label>
  )
}

export function NotificationPreferences() {
  const { t } = useTranslation(['notifications', 'common', 'settings'])
  const {
    preferences,
    preferencesLoading,
    preferencesError,
    pushStatus,
    savePreferences,
    setPushEnabled,
    enableDevicePush,
    disableDevicePush,
    refresh,
    refreshPushStatus,
  } = useNotifications()
  const [form, setForm] = useState<FormState | null>(null)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [deviceError, setDeviceError] = useState<string | null>(null)
  const [deviceNotice, setDeviceNotice] = useState<string | null>(null)
  const [pushWorking, setPushWorking] = useState(false)

  useEffect(() => {
    if (!form && !preferencesLoading && preferences) {
      setForm(toForm(preferences))
    }
  }, [form, preferences, preferencesLoading])

  const timezone =
    typeof Intl !== 'undefined'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
      : 'UTC'

  if (!form) {
    return (
      <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
        <div className="flex items-center gap-3 text-map-muted">
          <LoaderCircle aria-hidden="true" size={20} className="animate-spin" />
          <span>{t('common:loading')}</span>
        </div>
      </section>
    )
  }

  const updateForm = (patch: Partial<FormState>) => {
    setForm((current) => (current ? { ...current, ...patch } : current))
  }

  const handleSave = async () => {
    setNotice(null)
    setFormError(null)

    if (
      form.quiet_hours_enabled &&
      (!form.quiet_hours_start || !form.quiet_hours_end)
    ) {
      setFormError(t('notifications:quietHoursMissing'))
      return
    }
    if (
      form.quiet_hours_enabled &&
      form.quiet_hours_start === form.quiet_hours_end
    ) {
      setFormError(t('notifications:quietHoursSame'))
      return
    }

    setSaving(true)
    try {
      const result = await savePreferences({
        notify_system: form.notify_system,
        notify_traffic: form.notify_traffic,
        notify_updates: form.notify_updates,
        notify_social: form.notify_social,
        notify_promotions: form.notify_promotions,
        quiet_hours_enabled: form.quiet_hours_enabled,
        quiet_hours_timezone: timezone,
        quiet_hours_start: form.quiet_hours_start || null,
        quiet_hours_end: form.quiet_hours_end || null,
      })

      if (result.ok) {
        setNotice('notifications:preferencesSaved')
      } else {
        setFormError(t(result.error ?? 'notifications:preferencesError'))
      }
    } finally {
      setSaving(false)
    }
  }

  const handlePushToggle = async (enabled: boolean) => {
    setDeviceError(null)
    setDeviceNotice(null)
    setPushWorking(true)
    try {
      const result = await setPushEnabled(enabled)
      if (!result.ok) {
        setDeviceError(t(result.error ?? 'notifications:pushError'))
      } else {
        setDeviceNotice(
          enabled
            ? 'notifications:pushEnabledNotice'
            : 'notifications:pushDisabledNotice',
        )
      }
    } finally {
      setPushWorking(false)
    }
  }

  const handleDevicePush = async () => {
    const wasSubscribed = pushStatus.subscribed
    setDeviceError(null)
    setDeviceNotice(null)
    setPushWorking(true)
    try {
      const result = wasSubscribed
        ? await disableDevicePush()
        : await enableDevicePush()
      if (!result.ok) {
        setDeviceError(t(result.error ?? 'notifications:pushError'))
      } else {
        setDeviceNotice(
          wasSubscribed
            ? 'notifications:pushDeviceDisabled'
            : 'notifications:pushDeviceEnabled',
        )
      }
    } finally {
      setPushWorking(false)
    }
  }

  const pushAvailable =
    pushStatus.supported &&
    pushStatus.configured &&
    pushStatus.permission !== 'denied'
  const pushDescription = !pushStatus.supported
    ? t('notifications:pushUnsupported')
    : !pushStatus.configured
      ? t('notifications:pushNotConfigured')
      : pushStatus.permission === 'denied'
        ? t('notifications:pushPermissionDenied')
        : pushStatus.subscribed
          ? t('notifications:pushDeviceActive')
          : t('notifications:pushDeviceInactive')

  const quietActive = quietHoursActive(preferences)

  return (
    <div className="grid gap-5">
      {preferencesError ? (
        <FormAlert message={t(preferencesError)} />
      ) : null}

      {formError ? <FormAlert message={formError} /> : null}

      {notice ? (
        <p
          role="status"
          className="rounded-xl border border-success/40 bg-success/10 px-4 py-3 text-base leading-snug text-success"
        >
          {t(notice)}
        </p>
      ) : null}

      <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-map-surface text-mercedes-accent">
            <BellRing aria-hidden="true" size={18} />
          </span>
          <div>
            <h2 className="text-title font-semibold leading-tight">
              {t('notifications:categoriesTitle')}
            </h2>
            <p className="mt-1 text-base leading-relaxed text-map-muted">
              {t('notifications:categoriesBody')}
            </p>
          </div>
        </div>

        <div className="mt-4 divide-y divide-map-border/60">
          {CATEGORY_ROWS.map((row) => (
            <ToggleRow
              key={row.key}
              label={t(`notifications:categories.${row.category}`)}
              body={t(`notifications:categoryBodies.${row.category}`)}
              checked={form[row.key]}
              onChange={(checked) => updateForm({ [row.key]: checked })}
            />
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-map-surface text-mercedes-accent">
            <Smartphone aria-hidden="true" size={18} />
          </span>
          <div>
            <h2 className="text-title font-semibold leading-tight">
              {t('notifications:pushTitle')}
            </h2>
            <p className="mt-1 text-base leading-relaxed text-map-muted">
              {t('notifications:pushBody')}
            </p>
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-map-border/70 bg-map-primary/60 p-4">
          <ToggleRow
            label={t('notifications:pushMaster')}
            body={t('notifications:pushMasterBody')}
            checked={preferences?.push_enabled ?? true}
            disabled={pushWorking || saving}
            onChange={(checked) => void handlePushToggle(checked)}
          />

          <div className="mt-3 border-t border-map-border/60 pt-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-map-text">
                  {t('notifications:pushThisDevice')}
                </p>
                <p className="mt-0.5 text-sm leading-snug text-map-muted">
                  {pushDescription}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleDevicePush()}
                disabled={
                  pushWorking ||
                  saving ||
                  !pushAvailable ||
                  !(preferences?.push_enabled ?? true)
                }
                className={secondaryButtonClass}
              >
                {pushWorking ? (
                  <LoaderCircle
                    aria-hidden="true"
                    size={16}
                    className="animate-spin"
                  />
                ) : null}
                {pushStatus.subscribed
                  ? t('notifications:pushDisableDevice')
                  : t('notifications:pushEnableDevice')}
              </button>
            </div>
            {deviceError ? (
              <p role="alert" className="mt-3 text-sm leading-snug text-danger">
                {deviceError}
              </p>
            ) : null}
            {deviceNotice ? (
              <p role="status" className="mt-3 text-sm leading-snug text-success">
                {t(deviceNotice)}
              </p>
            ) : null}
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-map-surface text-mercedes-accent">
            <VolumeX aria-hidden="true" size={18} />
          </span>
          <div>
            <h2 className="text-title font-semibold leading-tight">
              {t('notifications:quietHoursTitle')}
            </h2>
            <p className="mt-1 text-base leading-relaxed text-map-muted">
              {t('notifications:quietHoursBody')}
            </p>
          </div>
        </div>

        <div className="mt-4">
          <ToggleRow
            label={t('notifications:quietHoursEnable')}
            body={t('notifications:quietHoursEnableBody')}
            checked={form.quiet_hours_enabled}
            onChange={(checked) =>
              updateForm({ quiet_hours_enabled: checked })
            }
          />
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-sm font-semibold text-map-text">
              {t('notifications:quietHoursStart')}
            </span>
            <input
              type="time"
              value={form.quiet_hours_start}
              disabled={!form.quiet_hours_enabled}
              onChange={(event) =>
                updateForm({ quiet_hours_start: event.target.value })
              }
              className="min-h-12 w-full rounded-lg border border-map-border bg-map-primary px-3 text-base text-map-text disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-semibold text-map-text">
              {t('notifications:quietHoursEnd')}
            </span>
            <input
              type="time"
              value={form.quiet_hours_end}
              disabled={!form.quiet_hours_enabled}
              onChange={(event) =>
                updateForm({ quiet_hours_end: event.target.value })
              }
              className="min-h-12 w-full rounded-lg border border-map-border bg-map-primary px-3 text-base text-map-text disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            />
          </label>
        </div>

        <p className="mt-3 flex items-center gap-2 text-sm text-map-muted">
          <Clock aria-hidden="true" size={15} />
          {t('notifications:quietHoursTimezone', { timezone })}
        </p>

        {quietActive ? (
          <p className="mt-3 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm leading-snug text-warning">
            {t('notifications:quietHoursActive')}
          </p>
        ) : null}

        <p className="mt-3 text-sm leading-snug text-map-muted">
          {t('notifications:quietHoursNote')}
        </p>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving}
          className={primaryButtonClass}
        >
          {saving ? (
            <LoaderCircle
              aria-hidden="true"
              size={18}
              className="animate-spin"
            />
          ) : null}
          {saving
            ? t('notifications:savingPreferences')
            : t('notifications:savePreferences')}
        </button>
        <button
          type="button"
          onClick={() => {
            void refresh()
            void refreshPushStatus()
          }}
          className={secondaryButtonClass}
        >
          {t('notifications:refresh')}
        </button>
      </div>
    </div>
  )
}
