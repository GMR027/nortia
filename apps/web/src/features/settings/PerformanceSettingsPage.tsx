import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check } from 'lucide-react'
import { useUserPreferences } from './UserPreferencesContext'
import { usePerformanceProfile } from '../performance/usePerformanceProfile'
import type { PerformanceMode } from '../performance/profile'
import {
  SettingsHeader,
  SettingsNotice,
  SettingsSection,
} from './SettingsUI'

const MODES: Array<{
  value: PerformanceMode
  titleKey: string
  bodyKey: string
}> = [
  {
    value: 'auto',
    titleKey: 'performanceAuto',
    bodyKey: 'performanceAutoHelp',
  },
  {
    value: 'fast',
    titleKey: 'performanceFast',
    bodyKey: 'performanceFastHelp',
  },
  {
    value: 'detailed',
    titleKey: 'performanceDetail',
    bodyKey: 'performanceDetailHelp',
  },
]

const PROFILE_KEYS = {
  low: 'performanceProfileLow',
  medium: 'performanceProfileMedium',
  high: 'performanceProfileHigh',
} as const

export function PerformanceSettingsPage() {
  const { t } = useTranslation(['settings', 'common'])
  const { preferences, loading, updatePreferences } = useUserPreferences()
  const resolvedProfile = usePerformanceProfile()
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const choose = async (mode: PerformanceMode) => {
    if (mode === preferences.performanceMode || busy) return

    setBusy(true)
    setNotice(null)
    setError(null)

    try {
      const saved = await updatePreferences({ performanceMode: mode })
      if (saved) {
        setNotice('performanceSaved')
      } else {
        setError('performanceSaveError')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="text-map-text">
      <div className="mx-auto w-full max-w-3xl">
        <SettingsHeader
          title={t('settings:performanceTitle')}
          subtitle={t('settings:performanceSubtitle')}
        />

        <div className="mt-6 grid gap-5">
          {error ? (
            <SettingsNotice tone="error">{t(`settings:${error}`)}</SettingsNotice>
          ) : null}
          {notice ? (
            <SettingsNotice>{t(`settings:${notice}`)}</SettingsNotice>
          ) : null}

          <SettingsSection
            title={t('settings:performanceModeTitle')}
            description={t('settings:performanceModeBody')}
          >
            <div
              className="grid gap-3"
              role="group"
              aria-label={t('settings:performanceModeTitle')}
            >
              {MODES.map((mode) => {
                const selected = preferences.performanceMode === mode.value
                return (
                  <button
                    key={mode.value}
                    type="button"
                    aria-pressed={selected}
                    disabled={loading || busy}
                    onClick={() => void choose(mode.value)}
                    className={`rounded-xl border px-4 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60 ${
                      selected
                        ? 'border-mercedes-accent bg-map-primary-strong'
                        : 'border-map-border bg-map-primary hover:border-mercedes-blue-gray'
                    }`}
                  >
                    <span className="flex items-center justify-between gap-3">
                      <span className="text-body font-semibold text-map-text">
                        {t(`settings:${mode.titleKey}`)}
                      </span>
                      {selected ? (
                        <Check
                          aria-hidden="true"
                          size={20}
                          className="text-mercedes-accent"
                        />
                      ) : null}
                    </span>
                    <span className="mt-1 block text-base leading-snug text-map-muted">
                      {t(`settings:${mode.bodyKey}`)}
                    </span>
                  </button>
                )
              })}
            </div>

            <p className="mt-4 text-base leading-snug text-map-muted">
              {t('settings:performanceResolved', {
                profile: t(`settings:${PROFILE_KEYS[resolvedProfile]}`),
              })}
            </p>
          </SettingsSection>
        </div>
      </div>
    </main>
  )
}
