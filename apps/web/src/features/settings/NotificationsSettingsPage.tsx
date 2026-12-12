import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { NotificationPreferences } from '../notifications/NotificationPreferences'
import { SettingsNav } from './SettingsNav'

export function NotificationsSettingsPage() {
  const { t } = useTranslation(['settings', 'auth'])

  return (
    <main className="min-h-dvh bg-map-primary px-4 py-6 text-map-text sm:px-6">
      <div className="mx-auto w-full max-w-3xl">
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
            {t('settings:notificationsTitle')}
          </h1>
          <p className="mt-2 text-body leading-relaxed text-map-muted">
            {t('settings:notificationsSubtitle')}
          </p>
        </header>

        <SettingsNav />

        <div className="mt-6">
          <NotificationPreferences />
        </div>
      </div>
    </main>
  )
}
