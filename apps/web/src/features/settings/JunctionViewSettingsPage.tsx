import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Columns2, MonitorSmartphone, RotateCcw, Rows2 } from 'lucide-react'
import {
  DEFAULT_JUNCTION_VIEW_SETTINGS,
  junctionControlVisibility,
  junctionSettingsEqual,
  type JunctionViewDuration,
  type JunctionViewLayout,
  type JunctionViewMode,
  type JunctionViewSettings,
  type JunctionViewTrigger,
} from '../navigation/junctionView'
import { useJunctionViewPreferences } from '../navigation/JunctionViewPreferencesContext'
import { JunctionViewPreview, ModeMiniPreview } from './JunctionViewPreview'
import {
  primaryButtonClass,
  secondaryButtonClass,
  SettingsHeader,
  SettingsNotice,
  SettingsSection,
} from './SettingsUI'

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

const LAYOUT_OPTIONS: Array<
  Option<JunctionViewLayout> & { icon: typeof Columns2 }
> = [
  {
    value: 'auto',
    titleKey: 'junctionLayoutAuto',
    bodyKey: 'junctionLayoutAutoBody',
    icon: MonitorSmartphone,
  },
  {
    value: 'top_bottom',
    titleKey: 'junctionLayoutTopBottom',
    bodyKey: 'junctionLayoutTopBottomBody',
    icon: Rows2,
  },
  {
    value: 'side_by_side',
    titleKey: 'junctionLayoutSide',
    bodyKey: 'junctionLayoutSideBody',
    icon: Columns2,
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
              <span
                aria-hidden="true"
                className={selected ? 'text-mercedes-accent' : 'text-map-muted'}
              >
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

function ModeSelector({
  value,
  onChange,
  disabled,
}: {
  value: JunctionViewMode
  onChange: (value: JunctionViewMode) => void
  disabled: boolean
}) {
  const { t } = useTranslation('settings')

  return (
    <div
      role="radiogroup"
      aria-label={t('junctionModeTitle')}
      className="grid gap-3 sm:grid-cols-3"
    >
      {MODE_OPTIONS.map((option) => {
        const selected = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={`rounded-xl border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50 ${
              selected
                ? 'border-mercedes-accent bg-map-primary-strong'
                : 'border-map-border bg-map-primary hover:border-mercedes-blue-gray'
            }`}
          >
            <ModeMiniPreview mode={option.value} />
            <span className="mt-3 flex items-center justify-between gap-2">
              <span className="text-base font-semibold text-map-text">
                {t(option.titleKey)}
              </span>
              {selected ? (
                <Check
                  aria-hidden="true"
                  size={18}
                  className="text-mercedes-accent"
                />
              ) : null}
            </span>
            <span className="mt-1 block text-sm leading-snug text-map-muted">
              {t(option.bodyKey)}
            </span>
          </button>
        )
      })}
    </div>
  )
}

function LayoutSegmented({
  value,
  onChange,
  disabled,
}: {
  value: JunctionViewLayout
  onChange: (value: JunctionViewLayout) => void
  disabled: boolean
}) {
  const { t } = useTranslation('settings')
  const selected =
    LAYOUT_OPTIONS.find((option) => option.value === value) ??
    LAYOUT_OPTIONS[0]

  return (
    <>
      <div
        role="radiogroup"
        aria-label={t('junctionLayoutTitle')}
        className="grid grid-cols-3 gap-1 rounded-xl border border-map-border bg-map-primary p-1"
      >
        {LAYOUT_OPTIONS.map((option) => {
          const Icon = option.icon
          const active = option.value === value

          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled}
              onClick={() => onChange(option.value)}
              className={`inline-flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg px-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50 ${
                active
                  ? 'bg-mercedes-accent text-accent-contrast'
                  : 'text-map-muted hover:bg-map-surface hover:text-map-text'
              }`}
            >
              <Icon aria-hidden="true" size={18} />
              <span>{t(option.titleKey)}</span>
            </button>
          )
        })}
      </div>
      <p className="mt-3 text-sm leading-snug text-map-muted">
        {t(selected.bodyKey)}
      </p>
    </>
  )
}

export function JunctionViewSettingsPage() {
  const { t } = useTranslation(['settings', 'common'])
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

  const savedSettings = useMemo<JunctionViewSettings>(
    () => ({
      mode: saved.mode,
      layout: saved.layout,
      trigger: saved.trigger,
      distanceM: saved.distanceM,
      duration: saved.duration,
    }),
    [saved.distanceM, saved.duration, saved.layout, saved.mode, saved.trigger],
  )
  const dirty = !junctionSettingsEqual(draft, savedSettings)
  const controls = junctionControlVisibility(draft)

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
    setNotice('settings:junctionRestoreNotice')
    setError(null)
  }

  return (
    <main className="text-map-text">
      <div className="mx-auto w-full max-w-5xl">
        <SettingsHeader
          title={t('settings:junctionViewTitle')}
          subtitle={t('settings:junctionViewSubtitle')}
        />

        <div className="mt-6 grid gap-5">
          {!saved.ready ? (
            <p
              role="status"
              className="rounded-xl border border-map-border bg-map-elevated px-4 py-3 text-base leading-snug text-map-muted"
            >
              {t('settings:junctionLoading')}
            </p>
          ) : null}
          {error ? (
            <SettingsNotice tone="error">{t(error)}</SettingsNotice>
          ) : null}
          {notice ? <SettingsNotice>{t(notice)}</SettingsNotice> : null}

          <JunctionViewPreview settings={draft} dirty={dirty} />

          <SettingsSection
            title={t('settings:junctionModeTitle')}
            description={t('settings:junctionModeBody')}
          >
            <ModeSelector
              value={draft.mode}
              onChange={(value) => update('mode', value)}
              disabled={!saved.ready}
            />

            {draft.mode === 'off' ? (
              <p className="mt-3 text-sm leading-snug text-mercedes-accent">
                {t('settings:junctionModeOffNote')}
              </p>
            ) : null}

            {draft.mode === 'fullscreen' ? (
              <p className="mt-3 text-sm leading-snug text-map-muted">
                {t('settings:junctionFullscreenLayoutNote')}
              </p>
            ) : null}
          </SettingsSection>

          {controls.layout || controls.trigger ? (
            <div
              className={`grid gap-5 ${
                controls.layout && controls.trigger ? 'lg:grid-cols-2' : ''
              }`}
            >
              {controls.layout ? (
                <SettingsSection
                  title={t('settings:junctionLayoutTitle')}
                  description={t('settings:junctionLayoutBody')}
                >
                  <LayoutSegmented
                    value={draft.layout}
                    onChange={(value) => update('layout', value)}
                    disabled={!saved.ready}
                  />
                </SettingsSection>
              ) : null}

              {controls.trigger ? (
                <SettingsSection
                  title={t('settings:junctionTriggerTitle')}
                  description={t('settings:junctionTriggerBody')}
                >
                  <OptionGroup
                    legend={t('settings:junctionTriggerTitle')}
                    options={TRIGGER_OPTIONS}
                    value={draft.trigger}
                    onChange={(value) => update('trigger', value)}
                    disabled={!saved.ready}
                  />
                  {draft.trigger === 'manual' ? (
                    <p className="mt-3 text-sm leading-snug text-map-muted">
                      {t('settings:junctionTriggerManualNote')}
                    </p>
                  ) : null}
                </SettingsSection>
              ) : null}
            </div>
          ) : null}

          {controls.distance || controls.duration ? (
            <div
              className={`grid gap-5 ${
                controls.distance && controls.duration ? 'lg:grid-cols-2' : ''
              }`}
            >
              {controls.distance ? (
                <SettingsSection
                  title={t('settings:junctionDistanceTitle')}
                  description={t('settings:junctionDistanceBody', {
                    distance: draft.distanceM,
                  })}
                >
                  <div className="flex items-center gap-4">
                    <input
                      type="range"
                      min={100}
                      max={1000}
                      step={50}
                      value={draft.distanceM}
                      disabled={!saved.ready}
                      onChange={(event) =>
                        update('distanceM', Number(event.target.value))
                      }
                      aria-label={t('settings:junctionDistanceTitle')}
                      aria-valuetext={`${draft.distanceM} m`}
                      className="h-3 w-full cursor-pointer accent-mercedes-accent disabled:cursor-not-allowed disabled:opacity-50"
                    />
                    <span className="min-w-20 shrink-0 text-right text-2xl font-semibold text-mercedes-accent">
                      {draft.distanceM} m
                    </span>
                  </div>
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
                </SettingsSection>
              ) : null}

              {controls.duration ? (
                <SettingsSection
                  title={t('settings:junctionDurationTitle')}
                  description={t('settings:junctionDurationBody')}
                >
                  <OptionGroup
                    legend={t('settings:junctionDurationTitle')}
                    options={DURATION_OPTIONS}
                    value={draft.duration}
                    onChange={(value) => update('duration', value)}
                    disabled={!saved.ready}
                  />
                </SettingsSection>
              ) : null}
            </div>
          ) : null}

          {draft.mode !== 'off' && draft.trigger === 'manual' ? (
            <p className="text-sm leading-snug text-map-muted">
              {t('settings:junctionManualDistanceNote')}
            </p>
          ) : null}

          <section className="rounded-2xl border border-map-border bg-map-elevated p-5 text-sm leading-snug text-map-muted shadow-panel sm:p-6">
            <p>{t('settings:junctionPrivacyNote')}</p>
          </section>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              className={primaryButtonClass}
              onClick={() => void handleSave()}
              disabled={busy || !saved.ready || !dirty}
            >
              {busy
                ? t('settings:savingJunctionView')
                : t('settings:saveJunctionView')}
            </button>
            <button
              type="button"
              onClick={restoreDefaults}
              disabled={!saved.ready}
              className={secondaryButtonClass}
            >
              <RotateCcw aria-hidden="true" size={18} />
              {t('settings:junctionRestoreDefaults')}
            </button>
          </div>
        </div>
      </div>
    </main>
  )
}
