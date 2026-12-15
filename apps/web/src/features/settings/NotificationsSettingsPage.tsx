import { useTranslation } from 'react-i18next'
import { NotificationPreferences } from '../notifications/NotificationPreferences'
import { BrandLogo } from '../../components/BrandLogo'

export function NotificationsSettingsPage() {
  const { t } = useTranslation(['settings', 'auth'])

  return (
    <main className="text-map-text">
      <div className="mx-auto w-full max-w-3xl">

        <header className="mt-4">
          <BrandLogo size={28} />
          <h1 className="mt-2 text-title font-semibold leading-tight sm:text-headline">
            {t('settings:notificationsTitle')}
          </h1>
          <p className="mt-2 text-body leading-relaxed text-map-muted">
            {t('settings:notificationsSubtitle')}
          </p>
        </header>

        <div className="mt-6">
          <NotificationPreferences />
        </div>
      </div>
    </main>
  )
}
