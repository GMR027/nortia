import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Download } from 'lucide-react'
import {
  errorReportsEnabled,
  setErrorReportsEnabled,
} from '../../lib/errorReporter'
import { useUserPreferences } from './UserPreferencesContext'
import type { ProfileVisibility } from './preferences'
import {
  secondaryButtonClass,
  SettingsHeader,
  SettingsNotice,
  SettingsSection,
  SettingsToggle,
} from './SettingsUI'

const VISIBILITY_OPTIONS: Array<{
  value: ProfileVisibility
  titleKey: string
  bodyKey: string
}> = [
  {
    value: 'private',
    titleKey: 'privacyVisibilityPrivate',
    bodyKey: 'privacyVisibilityPrivateBody',
  },
  {
    value: 'public',
    titleKey: 'privacyVisibilityPublic',
    bodyKey: 'privacyVisibilityPublicBody',
  },
]

export function PrivacySettingsPage() {
  const { t } = useTranslation('settings')
  const { preferences, loading, updatePreferences } = useUserPreferences()
  const [busy, setBusy] = useState(false)
  const [errorReports, setErrorReports] = useState(errorReportsEnabled)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const change = async (
    patch: Parameters<typeof updatePreferences>[0],
  ) => {
    if (busy) return

    setBusy(true)
    setNotice(null)
    setError(null)

    try {
      const saved = await updatePreferences(patch)
      if (saved) {
        setNotice('privacySaved')
      } else {
        setError('privacySaveError')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="text-map-text">
      <div className="mx-auto w-full max-w-3xl">
        <SettingsHeader
          title={t('privacyTitle')}
          subtitle={t('privacySubtitle')}
        />

        <div className="mt-6 grid gap-5">
          {error ? (
            <SettingsNotice tone="error">{t(error)}</SettingsNotice>
          ) : null}
          {notice ? <SettingsNotice>{t(notice)}</SettingsNotice> : null}

          <SettingsSection
            title={t('privacyLocationTitle')}
            description={t('privacyLocationBody')}
          >
            <SettingsToggle
              label={t('privacyLocationToggle')}
              description={t('privacyLocationToggleBody')}
              checked={preferences.locationConsent}
              disabled={loading || busy}
              onChange={(checked) =>
                void change({ locationConsent: checked })
              }
            />
            {!preferences.locationConsent ? (
              <p className="mt-3 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-base leading-snug text-warning">
                {t('privacyLocationOff')}
              </p>
            ) : null}
          </SettingsSection>

          <SettingsSection
            title={t('privacyVisibilityTitle')}
            description={t('privacyVisibilityBody')}
          >
            <div
              className="grid gap-3"
              role="radiogroup"
              aria-label={t('privacyVisibilityTitle')}
            >
              {VISIBILITY_OPTIONS.map((option) => {
                const selected = preferences.profileVisibility === option.value
                return (
                  <label
                    key={option.value}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 transition-colors ${
                      selected
                        ? 'border-mercedes-accent bg-map-primary-strong'
                        : 'border-map-border bg-map-primary hover:border-mercedes-blue-gray'
                    }`}
                  >
                    <input
                      type="radio"
                      name="profile-visibility"
                      value={option.value}
                      checked={selected}
                      disabled={loading || busy}
                      onChange={() =>
                        void change({ profileVisibility: option.value })
                      }
                      className="mt-1 size-5 shrink-0 accent-mercedes-accent"
                    />
                    <span>
                      <span className="block text-body font-semibold text-map-text">
                        {t(option.titleKey)}
                      </span>
                      <span className="mt-1 block text-base leading-snug text-map-muted">
                        {t(option.bodyKey)}
                      </span>
                    </span>
                  </label>
                )
              })}
            </div>
            <p className="mt-3 text-sm leading-snug text-map-muted">
              {t('privacyVisibilityNote')}
            </p>
          </SettingsSection>

          <SettingsSection
            title={t('privacyErrorsTitle')}
            description={t('privacyErrorsBody')}
          >
            <SettingsToggle
              label={t('privacyErrorsToggle')}
              description={t('privacyErrorsToggleBody')}
              checked={errorReports}
              onChange={(checked) => {
                setErrorReportsEnabled(checked)
                setErrorReports(checked)
              }}
            />
          </SettingsSection>

          <SettingsSection
            title={t('privacyExportTitle')}
            description={t('privacyExportBody')}
          >
            <Link
              to="/settings/danger-zone#export"
              className={secondaryButtonClass}
            >
              <Download aria-hidden="true" size={18} />
              {t('privacyExportAction')}
            </Link>
          </SettingsSection>
        </div>
      </div>
    </main>
  )
}
