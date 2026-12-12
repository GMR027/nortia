import { NavLink } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AnnouncementBanner } from '../announcements/AnnouncementBanner'

const links = [
  { to: '/settings/profile', key: 'navProfile' },
  { to: '/settings/security', key: 'navSecurity' },
  { to: '/settings/notifications', key: 'navNotifications' },
  { to: '/settings/map', key: 'navMap' },
  { to: '/settings/navigation', key: 'navNavigation' },
  { to: '/settings/voice', key: 'navVoice' },
  { to: '/settings/offline', key: 'navOffline' },
  { to: '/settings/marker', key: 'navMarker' },
  { to: '/settings/vehicle', key: 'navVehicle' },
  { to: '/settings/danger-zone', key: 'navDanger' },
] as const

export function SettingsNav() {
  const { t } = useTranslation('settings')

  return (
    <div className="mt-5">
      <AnnouncementBanner className="mb-3" />
      <nav
        aria-label={t('title')}
        className="flex flex-wrap gap-2 border-b border-map-border/70 pb-3"
      >
        {links.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            className={({ isActive }) =>
              `inline-flex min-h-11 items-center rounded-lg px-3 text-base font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                isActive
                  ? 'bg-mercedes-accent text-accent-contrast'
                  : 'text-map-muted hover:bg-map-surface hover:text-map-text'
              }`
            }
          >
            {t(link.key)}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
