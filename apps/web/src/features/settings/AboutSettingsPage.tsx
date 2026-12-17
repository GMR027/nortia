import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  ExternalLink,
  Globe,
  LifeBuoy,
  Mail,
  Megaphone,
  Sparkles,
} from 'lucide-react'
import { APP_VERSION } from '../../lib/version'
import { LEGAL_TYPES, legalTypeToSlug } from '../legal/types'
import { InstallPromptCard } from '../pwa/InstallPromptCard'
import { SettingsHeader, SettingsSection } from './SettingsUI'

const SUPPORT_EMAIL = 'soporte@nortia.local'

export function AboutSettingsPage() {
  const { t } = useTranslation(['settings', 'legal'])

  return (
    <main className="text-map-text">
      <div className="mx-auto w-full max-w-3xl">
        <SettingsHeader
          title={t('settings:aboutTitle')}
          subtitle={t('settings:aboutSubtitle')}
        />

        <div className="mt-6 grid gap-5">
          <SettingsSection
            title={t('settings:aboutVersionTitle')}
            description={t('settings:aboutVersionBody')}
          >
            <dl className="grid gap-3 text-base sm:grid-cols-2">
              <div className="rounded-xl border border-map-border bg-map-primary px-4 py-3">
                <dt className="text-sm font-semibold uppercase tracking-wide text-map-muted">
                  {t('settings:aboutVersionLabel')}
                </dt>
                <dd className="mt-1 text-body font-semibold">v{APP_VERSION}</dd>
              </div>
              <div className="rounded-xl border border-map-border bg-map-primary px-4 py-3">
                <dt className="text-sm font-semibold uppercase tracking-wide text-map-muted">
                  {t('settings:aboutChannelLabel')}
                </dt>
                <dd className="mt-1 text-body font-semibold">
                  {t('settings:aboutChannelStable')}
                </dd>
              </div>
            </dl>

            <Link
              to="/whats-new"
              className="mt-4 flex min-h-14 items-center gap-3 rounded-xl border border-map-border bg-map-primary px-4 py-3 transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <Sparkles
                aria-hidden="true"
                size={20}
                className="shrink-0 text-mercedes-accent"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-body font-semibold">
                  {t('settings:aboutWhatsNewTitle')}
                </span>
                <span className="mt-0.5 block text-sm text-map-muted">
                  {t('settings:aboutWhatsNewBody')}
                </span>
              </span>
              <Megaphone
                aria-hidden="true"
                size={18}
                className="shrink-0 text-map-muted"
              />
            </Link>

            <Link
              to="/settings/credits"
              className="mt-3 flex min-h-14 items-center gap-3 rounded-xl border border-map-border bg-map-primary px-4 py-3 transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <Globe
                aria-hidden="true"
                size={20}
                className="shrink-0 text-mercedes-accent"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-body font-semibold">
                  {t('settings:aboutCreditsTitle')}
                </span>
                <span className="mt-0.5 block text-sm text-map-muted">
                  {t('settings:aboutCreditsBody')}
                </span>
              </span>
              <ExternalLink
                aria-hidden="true"
                size={18}
                className="shrink-0 text-map-muted"
              />
            </Link>
          </SettingsSection>

          <SettingsSection
            title={t('settings:aboutInstallTitle')}
            description={t('settings:aboutInstallBody')}
          >
            <InstallPromptCard />
          </SettingsSection>

          <SettingsSection
            title={t('settings:aboutLegalTitle')}
            description={t('settings:aboutLegalBody')}
          >
            <ul className="grid gap-2 sm:grid-cols-2">
              {LEGAL_TYPES.map((type) => (
                <li key={type}>
                  <Link
                    to={`/legal/${legalTypeToSlug(type)}`}
                    className="inline-flex min-h-11 items-center gap-2 text-base font-semibold text-mercedes-accent underline decoration-mercedes-accent/40 underline-offset-4 hover:decoration-mercedes-accent"
                  >
                    {t(`legal:documents.${type}`)}
                    <ExternalLink aria-hidden="true" size={15} />
                  </Link>
                </li>
              ))}
            </ul>
          </SettingsSection>

          <SettingsSection
            title={t('settings:aboutSupportTitle')}
            description={t('settings:aboutSupportBody')}
          >
            <Link
              to="/support"
              className="mb-3 flex min-h-14 items-center gap-3 rounded-xl border border-mercedes-accent/50 bg-mercedes-accent/10 px-4 py-3 transition-colors hover:bg-mercedes-accent/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <LifeBuoy
                aria-hidden="true"
                size={20}
                className="shrink-0 text-mercedes-accent"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-body font-semibold">
                  {t('settings:aboutSupportCta')}
                </span>
                <span className="mt-0.5 block text-sm text-map-muted">
                  {t('settings:aboutSupportCtaBody')}
                </span>
              </span>
            </Link>
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="inline-flex min-h-12 items-center gap-3 rounded-lg border border-map-border bg-map-primary px-4 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <Mail
                aria-hidden="true"
                size={18}
                className="text-mercedes-accent"
              />
              {SUPPORT_EMAIL}
            </a>
            <p className="mt-3 text-sm leading-snug text-map-muted">
              {t('settings:aboutSupportNote')}
            </p>
          </SettingsSection>
        </div>
      </div>
    </main>
  )
}
