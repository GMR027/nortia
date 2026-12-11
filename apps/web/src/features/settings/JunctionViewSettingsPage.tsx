import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { FormAlert } from '../auth/FormAlert'
import { SettingsNav } from './SettingsNav'
import {
  DEFAULT_JUNCTION_VIEW_SETTINGS,
  type JunctionViewDuration,
  type JunctionViewLayout,
  type JunctionViewMode,
  type JunctionViewSettings,
  type JunctionViewTrigger,
} from '../navigation/junctionView'
import { useJunctionViewPreferences } from '../navigation/JunctionViewPreferencesContext'

const primaryButtonClass =
  'min-h-12 rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

type Option<T extends string> = {
  value: T
  titleKey: string
  bodyKey: string
}

const MODE_OPTIONS: Array<Option<JunctionViewMode>> = [
  {
    value: 'split',
    titleKey: 'junctionModeSplit',
    bodyKey: 'junctionModeSplitBody',
  },
  {
    value: 'fullscreen',
    titleKey: 'junctionModeFullscreen',
    bodyKey: 'junctionModeFullscreenBody',
  },
  {
    value: 'off',
    titleKey: 'junctionModeOff',
    bodyKey: 'junctionModeOffBody',
  },
]

const LAYOUT_OPTIONS: Array<Option<JunctionViewLayout>> = [
  {
    value: 'auto',
    titleKey: 'junctionLayoutAuto',
    bodyKey: 'junctionLayoutAutoBody',
  },
  {
    value: 'top_bottom',
    titleKey: 'junctionLayoutTopBottom',
    bodyKey: 'junctionLayoutTopBottomBody',
  },
  {
    value: 'side_by_side',
    titleKey: 'junctionLayoutSide',
    bodyKey: 'junctionLayoutSideBody',
  },
]

const TRIGGER_OPTIONS: Array<Option<JunctionViewTrigger>> = [
  {
    value: 'all_maneuvers',
    titleKey: 'junctionTriggerAll',
    bodyKey: 'junctionTriggerAllBody',
  },
  {
    value: 'complex_only',
    titleKey: 'junctionTriggerComplex',
    bodyKey: 'junctionTriggerComplexBody',
  },
  {
    value: 'manual',
    titleKey: 'junctionTriggerManual',
    bodyKey: 'junctionTriggerManualBody',
  },
]

const DURATION_OPTIONS: Array<Option<JunctionViewDuration>> = [
  {
    value: 'until_passed',
    titleKey: 'junctionDurationUntilPassed',
    bodyKey: 'junctionDurationUntilPassedBody',
  },
  {
    value: '3s',
    titleKey: 'junctionDuration3s',
    bodyKey: 'junctionDuration3sBody',
  },
  {
    value: '5s',
    titleKey: 'junctionDuration5s',
    bodyKey: 'junctionDuration5sBody',
  },
]

function OptionGroup<T extends string>({
  legend,
  options,
  value,
  onChange,
  disabled = false,
}: {
  legend: string
  options: Array<Option<T>>
  value: T
  onChange: (value: T) => void
  disabled?: boolean
}) {
  const { t } = useTranslation('settings')

  return (
    <div role="radiogroup" aria-label={legend} className="grid gap-3 sm:grid-cols-3">
      {options.map((option) => {
        const selected = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={`min-h-24 rounded-xl border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50 ${
              selected
                ? 'border-mercedes-accent bg-map-primary-strong'
                : 'border-map-border bg-map-primary hover:border-mercedes-blue-gray'
            }`}
          >
            <span className="flex items-center justify-between gap-2">
              <span className="text-base font-semibold text-map-text">
                {t(option.titleKey)}
              </span>
              <span aria-hidden="true" className={selected ? 'text-mercedes-accent' : 'text-map-muted'}>
                {selected ? '●' : '○'}
              </span>
            </span>
            <span className="mt-2 block text-sm leading-snug text-map-muted">
              {t(option.bodyKey)}
            </span>
          </button>
        )
      })}
    </div>
  )
}

export function JunctionViewSettingsPage() {
  const { t } = useTranslation(['settings', 'auth'])
  const saved = useJunctionViewPreferences()
  const [draft, setDraft] = useState<JunctionViewSettings>({
    mode: saved.mode,
    layout: saved.layout,
    trigger: saved.trigger,
    distanceM: saved.distanceM,
    duration: saved.duration,
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    setDraft({
      mode: saved.mode,
      layout: saved.layout,
      trigger: saved.trigger,
      distanceM: saved.distanceM,
      duration: saved.duration,
    })
  }, [saved.distanceM, saved.duration, saved.layout, saved.mode, saved.trigger])

  const update = <K extends keyof JunctionViewSettings>(
    key: K,
    value: JunctionViewSettings[K],
  ) => {
    setDraft((current) => ({ ...current, [key]: value }))
    setNotice(null)
    setError(null)
  }

  const handleSave = async () => {
    setBusy(true)
    setError(null)
    setNotice(null)

    try {
      const ok = await saved.updateSettings(draft)
      if (ok) {
        setNotice('settings:junctionViewSaved')
      } else {
        setError('settings:junctionViewSaveError')
      }
    } finally {
      setBusy(false)
    }
  }

  const restoreDefaults = () => {
    setDraft({ ...DEFAULT_JUNCTION_VIEW_SETTINGS })
    setNotice(null)
    setError(null)
  }

  return (
    <main className="min-h-dvh bg-map-primary px-4 py-6 text-map-text sm:px-6">
      <div className="mx-auto w-full max-w-5xl">
        <Link
          to="/map"
          className="inline-block text-base text-map-muted underline decoration-map-muted/40 underline-offset-4 transition-colors hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {t('auth:backToMap')}
        </Link>

        <header className="mt-4">
          <p className="text-base font-semibold uppercase tracking-[0.18em] text-mercedes-accent">
            Nortia
          </p>
          <h1 className="mt-2 text-title font-semibold leading-tight sm:text-headline">
            {t('settings:junctionViewTitle')}
          </h1>
          <p className="mt-2 text-body leading-relaxed text-map-muted">
            {t('settings:junctionViewSubtitle')}
          </p>
        </header>

        <SettingsNav />

        <div className="mt-6 grid gap-5">
          {!saved.ready ? (
            <p
              role="status"
              className="rounded-xl border border-map-border bg-map-elevated px-4 py-3 text-base leading-snug text-map-muted"
            >
              {t('settings:junctionLoading')}
            </p>
          ) : null}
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
            <h2 className="text-title font-semibold leading-tight">
              {t('settings:junctionModeTitle')}
            </h2>
            <p className="mt-2 text-body leading-relaxed text-map-muted">
              {t('settings:junctionModeBody')}
            </p>
            <div className="mt-5">
              <OptionGroup
                legend={t('settings:junctionModeTitle')}
                options={MODE_OPTIONS}
                value={draft.mode}
                onChange={(value) => update('mode', value)}
                disabled={!saved.ready}
              />
            </div>
            {draft.mode === 'off' ? (
              <p className="mt-3 text-sm leading-snug text-mercedes-accent">
                {t('settings:junctionModeOffNote')}
              </p>
            ) : null}
          </section>

          <div className="grid gap-5 lg:grid-cols-2">
            <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
              <h2 className="text-title font-semibold leading-tight">
                {t('settings:junctionLayoutTitle')}
              </h2>
              <p className="mt-2 text-body leading-relaxed text-map-muted">
                {t('settings:junctionLayoutBody')}
              </p>
              <div className="mt-5">
                <OptionGroup
                  legend={t('settings:junctionLayoutTitle')}
                  options={LAYOUT_OPTIONS}
                  value={draft.layout}
                  onChange={(value) => update('layout', value)}
                  disabled={!saved.ready || draft.mode === 'off'}
                />
              </div>
            </section>

            <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
              <h2 className="text-title font-semibold leading-tight">
                {t('settings:junctionTriggerTitle')}
              </h2>
              <p className="mt-2 text-body leading-relaxed text-map-muted">
                {t('settings:junctionTriggerBody')}
              </p>
              <div className="mt-5">
                <OptionGroup
                  legend={t('settings:junctionTriggerTitle')}
                  options={TRIGGER_OPTIONS}
                  value={draft.trigger}
                  onChange={(value) => update('trigger', value)}
                  disabled={!saved.ready || draft.mode === 'off'}
                />
              </div>
              {draft.trigger === 'manual' ? (
                <p className="mt-3 text-sm leading-snug text-map-muted">
                  {t('settings:junctionTriggerManualNote')}
                </p>
              ) : null}
            </section>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-title font-semibold leading-tight">
                  {t('settings:junctionDistanceTitle')}
                </h2>
                <span className="text-2xl font-semibold text-mercedes-accent">
                  {draft.distanceM} m
                </span>
              </div>
              <p className="mt-2 text-body leading-relaxed text-map-muted">
                {t('settings:junctionDistanceBody', { distance: draft.distanceM })}
              </p>
              <label className="mt-5 block">
                <span className="sr-only">{t('settings:junctionDistanceTitle')}</span>
                <input
                  type="range"
                  min={100}
                  max={1000}
                  step={50}
                  value={draft.distanceM}
                  disabled={!saved.ready || draft.mode === 'off'}
                  onChange={(event) =>
                    update('distanceM', Number(event.target.value))
                  }
                  aria-valuetext={`${draft.distanceM} m`}
                  className="h-3 w-full cursor-pointer accent-mercedes-accent disabled:cursor-not-allowed disabled:opacity-50"
                />
              </label>
              <div className="mt-2 flex justify-between text-xs text-map-muted">
                <span>100 m</span>
                <span>200 m</span>
                <span>400 m</span>
                <span>600 m</span>
                <span>1000 m</span>
              </div>
              <p className="mt-3 text-sm leading-snug text-map-muted">
                {t('settings:junctionDistanceHint')}
              </p>
            </section>

            <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
              <h2 className="text-title font-semibold leading-tight">
                {t('settings:junctionDurationTitle')}
              </h2>
              <p className="mt-2 text-body leading-relaxed text-map-muted">
                {t('settings:junctionDurationBody')}
              </p>
              <div className="mt-5">
                <OptionGroup
                  legend={t('settings:junctionDurationTitle')}
                  options={DURATION_OPTIONS}
                  value={draft.duration}
                  onChange={(value) => update('duration', value)}
                  disabled={!saved.ready || draft.mode === 'off'}
                />
              </div>
            </section>
          </div>

          <section className="rounded-2xl border border-map-border bg-map-elevated p-5 text-sm leading-snug text-map-muted shadow-panel sm:p-6">
            <p>{t('settings:junctionPrivacyNote')}</p>
          </section>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              className={primaryButtonClass}
              onClick={() => void handleSave()}
              disabled={busy || !saved.ready}
            >
              {busy ? t('settings:savingJunctionView') : t('settings:saveJunctionView')}
            </button>
            <button
              type="button"
              onClick={restoreDefaults}
              disabled={!saved.ready}
              className="min-h-12 rounded-lg border border-map-border px-4 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50"
            >
              {t('settings:junctionRestoreDefaults')}
            </button>
          </div>
        </div>
      </div>
    </main>
  )
}
