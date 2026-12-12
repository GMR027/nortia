import { useTranslation } from 'react-i18next'
import { VoiceSettingsPanel } from './VoiceSettingsPanel'

export function VoiceSettingsPage() {
  const { t } = useTranslation(['settings', 'auth'])

  return (
    <main className="text-map-text">
      <div className="mx-auto w-full max-w-5xl">

        <header className="mt-4">
          <p className="text-base font-semibold uppercase tracking-[0.18em] text-mercedes-accent">
            Nortia
          </p>
          <h1 className="mt-2 text-title font-semibold leading-tight sm:text-headline">
            {t('settings:voiceTitle')}
          </h1>
          <p className="mt-2 text-body leading-relaxed text-map-muted">
            {t('settings:voiceSubtitle')}
          </p>
        </header>

        <div className="mt-6">
          <VoiceSettingsPanel />
        </div>
      </div>
    </main>
  )
}
