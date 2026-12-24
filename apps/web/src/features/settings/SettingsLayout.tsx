import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  Accessibility,
  AlertTriangle,
  ArrowLeft,
  Bell,
  Bookmark,
  Car,
  Gauge,
  Globe,
  HardDrive,
  Info,
  Inbox,
  LifeBuoy,
  Lock,
  Map,
  MapPin,
  Menu,
  Navigation,
  Route,
  Scale,
  Settings,
  Shield,
  Tag,
  User,
  Volume2,
  WifiOff,
  X,
} from 'lucide-react'
import { BrandLogo } from '../../components/BrandLogo'
import { AnnouncementBanner } from '../announcements/AnnouncementBanner'
import { useAuth } from '../auth/AuthContext'
import { isTeamRole } from '../support/types'

type SettingsLink = {
  to: string
  key: string
  icon: typeof User
}

type SettingsGroup = {
  key: string
  links: SettingsLink[]
}

/** Solo para el equipo: mensajes de todas las personas. */
const SUPPORT_INBOX_LINK: SettingsLink = {
  to: '/support/inbox',
  key: 'navSupportInbox',
  icon: Inbox,
}

export const SETTINGS_GROUPS: SettingsGroup[] = [
  {
    key: 'sidebarAccount',
    links: [
      { to: '/settings/profile', key: 'navProfile', icon: User },
      { to: '/settings/security', key: 'navSecurity', icon: Shield },
      { to: '/settings/notifications', key: 'navNotifications', icon: Bell },
    ],
  },
  {
    key: 'sidebarContent',
    links: [
      { to: '/places', key: 'navPlaces', icon: Bookmark },
      { to: '/places/markers', key: 'navPlaceMarkers', icon: Tag },
      { to: '/tracks', key: 'navTracks', icon: Route },
    ],
  },
  {
    key: 'sidebarNavigation',
    links: [
      {
        to: '/settings/navigation/view',
        key: 'navJunctionView',
        icon: Navigation,
      },
      { to: '/settings/navigation/marker', key: 'navMarker', icon: MapPin },
      { to: '/settings/vehicle', key: 'navVehicle', icon: Car },
    ],
  },
  {
    key: 'sidebarMaps',
    links: [
      { to: '/settings/map', key: 'navMap', icon: Map },
      { to: '/settings/voice', key: 'navVoice', icon: Volume2 },
      { to: '/settings/offline', key: 'navOffline', icon: WifiOff },
      { to: '/settings/route-packs', key: 'navRoutePacks', icon: Route },
      { to: '/settings/storage', key: 'navStorage', icon: HardDrive },
    ],
  },
  {
    key: 'sidebarExperience',
    links: [
      { to: '/settings/performance', key: 'navPerformance', icon: Gauge },
      {
        to: '/settings/accessibility',
        key: 'navAccessibility',
        icon: Accessibility,
      },
    ],
  },
  {
    key: 'sidebarPrivacy',
    links: [
      { to: '/settings/privacy', key: 'navPrivacy', icon: Lock },
      { to: '/settings/legal', key: 'navLegal', icon: Scale },
      { to: '/support', key: 'navSupport', icon: LifeBuoy },
      { to: '/settings/credits', key: 'navCredits', icon: Globe },
      { to: '/settings/about', key: 'navAbout', icon: Info },
      {
        to: '/settings/danger-zone',
        key: 'navDanger',
        icon: AlertTriangle,
      },
    ],
  },
]

function SettingsNavigation({
  id,
  onNavigate,
}: {
  id?: string
  onNavigate?: () => void
}) {
  const { t } = useTranslation('settings')
  const { profile } = useAuth()
  const isAdmin = isTeamRole(profile?.role)

  return (
    <nav id={id} aria-label={t('sidebarLabel')} className="grid gap-5">
      {SETTINGS_GROUPS.map((group) => (
        <div key={group.key}>
          <p className="px-3 text-sm font-bold uppercase tracking-[0.14em] text-map-muted">
            {t(group.key)}
          </p>
          <ul className="mt-2 grid gap-1">
            {[
              ...group.links,
              ...(isAdmin && group.links.some((link) => link.to === '/support')
                ? [SUPPORT_INBOX_LINK]
                : []),
            ].map((link) => {
              const Icon = link.icon
              return (
                <li key={link.to}>
                  <NavLink
                    to={link.to}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      `flex min-h-11 items-center gap-3 rounded-lg px-3 text-base font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                        isActive
                          ? 'bg-mercedes-accent text-accent-contrast'
                          : 'text-map-muted hover:bg-map-elevated hover:text-map-text'
                      }`
                    }
                  >
                    <Icon aria-hidden="true" size={19} className="shrink-0" />
                    <span>{t(link.key)}</span>
                  </NavLink>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </nav>
  )
}

export function SettingsLayout() {
  const { t } = useTranslation('settings')
  const location = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    setMenuOpen(false)
  }, [location.pathname])

  return (
    <div className="min-h-dvh bg-map-primary text-map-text lg:flex">
      <aside className="sticky top-0 hidden h-dvh w-72 shrink-0 overflow-y-auto border-r border-map-border bg-map-surface/50 px-4 py-6 lg:block">
        <Link
          to="/map"
          className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-base font-semibold text-map-muted transition-colors hover:bg-map-elevated hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <ArrowLeft aria-hidden="true" size={18} />
          {t('backToMap')}
        </Link>

        <div className="mt-6 px-3">
          <BrandLogo size={44} />
          <p className="mt-2 text-title font-semibold leading-tight">
            {t('title')}
          </p>
        </div>

        <div className="mt-6">
          <SettingsNavigation />
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 border-b border-map-border bg-map-primary/95 px-4 py-3 backdrop-blur lg:hidden">
          <div className="flex items-center justify-between gap-3">
            <Link
              to="/map"
              aria-label={t('backToMap')}
              className="inline-flex size-11 items-center justify-center rounded-lg text-map-muted transition-colors hover:bg-map-elevated hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <ArrowLeft aria-hidden="true" size={20} />
            </Link>
            <p className="flex items-center gap-2 text-body font-semibold">
              <Settings aria-hidden="true" size={18} />
              {t('title')}
            </p>
            <button
              type="button"
              aria-expanded={menuOpen}
              aria-controls="settings-mobile-nav"
              aria-label={menuOpen ? t('closeMenu') : t('openMenu')}
              onClick={() => setMenuOpen((current) => !current)}
              className="inline-flex size-11 items-center justify-center rounded-lg border border-map-border bg-map-primary text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              {menuOpen ? (
                <X aria-hidden="true" size={20} />
              ) : (
                <Menu aria-hidden="true" size={20} />
              )}
            </button>
          </div>

          {menuOpen ? (
            <div
              id="settings-mobile-nav"
              className="mt-3 max-h-[70dvh] overflow-y-auto rounded-xl border border-map-border bg-map-elevated p-3 shadow-panel"
            >
              <SettingsNavigation onNavigate={() => setMenuOpen(false)} />
            </div>
          ) : null}
        </header>

        <div className="px-4 py-6 sm:px-6 lg:px-8">
          <AnnouncementBanner className="mb-5" />
          <Outlet />
        </div>
      </div>
    </div>
  )
}
