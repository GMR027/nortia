import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useUserPreferences } from './UserPreferencesContext'
import {
  SettingsHeader,
  SettingsNotice,
  SettingsSection,
  SettingsToggle,
} from './SettingsUI'

type A11yPatch = {
  a11yTextLarge?: boolean
  a11yHighContrast?: boolean
  a11yReduceMotion?: boolean
}

export function AccessibilitySettingsPage() {
  const { t } = useTranslation('settings')
  const { preferences, loading, updatePreferences } = useUserPreferences()
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const change = async (patch: A11yPatch) => {
    if (busy) return

    setBusy(true)
    setNotice(null)
    setError(null)

    try {
      const saved = await updatePreferences(patch)
      if (saved) {
        setNotice('a11ySaved')
      } else {
        setError('a11ySaveError')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="text-map-text">
      <div className="mx-auto w-full max-w-3xl">
        <SettingsHeader
          title={t('accessibilityTitle')}
          subtitle={t('accessibilitySubtitle')}
        />

        <div className="mt-6 grid gap-5">
          {error ? (
            <SettingsNotice tone="error">{t(error)}</SettingsNotice>
          ) : null}
          {notice ? <SettingsNotice>{t(notice)}</SettingsNotice> : null}

          <SettingsSection
            title={t('a11yOptionsTitle')}
            description={t('a11yOptionsBody')}
          >
            <div className="grid gap-4">
              <SettingsToggle
                label={t('a11yTextLarge')}
                description={t('a11yTextLargeBody')}
                checked={preferences.a11yTextLarge}
                disabled={loading || busy}
                onChange={(checked) => void change({ a11yTextLarge: checked })}
              />
              <SettingsToggle
                label={t('a11yHighContrast')}
                description={t('a11yHighContrastBody')}
                checked={preferences.a11yHighContrast}
                disabled={loading || busy}
                onChange={(checked) =>
                  void change({ a11yHighContrast: checked })
                }
              />
              <SettingsToggle
                label={t('a11yReduceMotion')}
                description={t('a11yReduceMotionBody')}
                checked={preferences.a11yReduceMotion}
                disabled={loading || busy}
                onChange={(checked) =>
                  void change({ a11yReduceMotion: checked })
                }
              />
            </div>
          </SettingsSection>

          <p className="text-base leading-relaxed text-map-muted">
            {t('a11yNote')}
          </p>
        </div>
      </div>
    </main>
  )
}
