import { useTranslation } from 'react-i18next'
import { CREDIT_LINKS } from '../legal/credits'
import { SettingsHeader, SettingsSection } from './SettingsUI'

export function CreditsSettingsPage() {
  const { t } = useTranslation(['settings', 'legal'])

  return (
    <main className="text-map-text">
      <div className="mx-auto w-full max-w-3xl">
        <SettingsHeader
          title={t('settings:creditsPageTitle')}
          subtitle={t('settings:creditsPageSubtitle')}
        />

        <div className="mt-6 grid gap-5">
          <SettingsSection
            title={t('legal:creditsTitle')}
            description={t('settings:creditsPageBody')}
          >
            <p className="text-base leading-relaxed text-map-muted">
              {t('legal:creditsIntro')}
            </p>
            <ul className="mt-4 grid gap-2">
              {CREDIT_LINKS.map((link) => (
                <li key={link.key}>
                  <a
                    href={link.href}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-map-border bg-map-primary px-3 text-base text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    <span>{t(`legal:${link.labelKey}`)}</span>
                    <span aria-hidden="true" className="text-mercedes-accent">
                      ↗
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </SettingsSection>
        </div>
      </div>
    </main>
  )
}
