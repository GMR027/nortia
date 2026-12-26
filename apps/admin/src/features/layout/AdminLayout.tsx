import { useEffect, useState } from 'react'
import {
  Link,
  NavLink,
  Navigate,
  Outlet,
  useLocation,
} from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  Bug,
  FileText,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  ScrollText,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react'
import { LocaleSwitcher } from '@nortia/shared/i18n'
import { Badge } from '../../components/ui/badge'
import { Button } from '../../components/ui/button'
import { useAdminAuth } from '../auth/AdminAuthContext'

const LINKS = [
  { to: '/overview', key: 'sidebar.overview', icon: LayoutDashboard },
  { to: '/users', key: 'sidebar.users', icon: Users },
  { to: '/content', key: 'sidebar.content', icon: FileText },
  { to: '/moderation', key: 'sidebar.moderation', icon: ShieldAlert },
  { to: '/tickets', key: 'sidebar.tickets', icon: LifeBuoy },
  { to: '/audit', key: 'sidebar.audit', icon: ScrollText },
  { to: '/errors', key: 'sidebar.errors', icon: Bug },
] as const

function Navigation({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useTranslation('admin')

  return (
    <nav aria-label={t('navLabel')} className="grid gap-1">
      {LINKS.map((link) => {
        const Icon = link.icon
        return (
          <NavLink
            key={link.to}
            to={link.to}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                isActive
                  ? 'bg-mercedes-accent text-accent-contrast'
                  : 'text-map-muted hover:bg-map-elevated hover:text-map-text'
              }`
            }
          >
            <Icon aria-hidden="true" size={18} />
            {t(link.key)}
          </NavLink>
        )
      })}
    </nav>
  )
}

export function AdminLayout() {
  const { t } = useTranslation(['admin', 'common'])
  const { profile, loading, signOut } = useAdminAuth()
  const location = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    setMenuOpen(false)
  }, [location.pathname])

  useEffect(() => {
    document.title = t('admin:documentTitle')
  }, [t])

  if (loading) {
    return (
      <main className="grid min-h-dvh place-items-center bg-map-primary text-map-muted">
        {t('common:loading')}
      </main>
    )
  }

  if (!profile) {
    return <Navigate to="/login" replace />
  }

  const roleLabel =
    profile.role === 'super_admin'
      ? t('admin:users.roleSuper')
      : t('admin:users.roleAdmin')

  return (
    <div className="min-h-dvh bg-map-primary text-map-text lg:flex">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 overflow-y-auto border-r border-map-border bg-map-surface/50 px-4 py-6 lg:block">
        <Link to="/overview" className="block px-3">
          <img
            src="/icons/icon-192.png"
            alt=""
            width={44}
            height={44}
            className="rounded-[22%] shadow-sm"
          />
          <p className="mt-3 text-sm font-semibold uppercase tracking-[0.18em] text-mercedes-accent">
            {t('admin:eyebrow')}
          </p>
          <p className="mt-1 text-title font-semibold">
            {t('admin:title')}
          </p>
        </Link>

        <div className="mt-6">
          <Navigation />
        </div>

        <div className="mt-8 border-t border-map-border px-3 pt-4">
          <p className="truncate text-sm font-semibold">
            {profile.username || profile.display_name || profile.id}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge tone={profile.role === 'super_admin' ? 'accent' : 'neutral'}>
              {roleLabel}
            </Badge>
            <LocaleSwitcher />
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void signOut()}
            className="mt-4 w-full justify-start"
          >
            <LogOut aria-hidden="true" size={17} />
            {t('admin:logout')}
          </Button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 border-b border-map-border bg-map-primary/95 px-4 py-3 backdrop-blur lg:hidden">
          <div className="flex items-center justify-between gap-3">
            <Link to="/overview" className="flex min-w-0 items-center gap-2.5">
              <img
                src="/icons/icon-192.png"
                alt=""
                width={34}
                height={34}
                className="shrink-0 rounded-[22%] shadow-sm"
              />
              <span className="min-w-0">
                <p className="truncate text-xs font-semibold uppercase tracking-[0.16em] text-mercedes-accent">
                  {t('admin:eyebrow')}
                </p>
                <p className="truncate text-sm font-semibold">
                  {t('admin:title')}
                </p>
              </span>
            </Link>
            <button
              type="button"
              aria-label={t('admin:navLabel')}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((current) => !current)}
              className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg border border-map-border text-map-text"
            >
              {menuOpen ? <X size={19} /> : <Menu size={19} />}
            </button>
          </div>

          {menuOpen ? (
            <div className="mt-3 rounded-xl border border-map-border bg-map-elevated p-3">
              <Navigation onNavigate={() => setMenuOpen(false)} />
              <div className="mt-3 border-t border-map-border pt-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <Badge
                    tone={
                      profile.role === 'super_admin' ? 'accent' : 'neutral'
                    }
                  >
                    {roleLabel}
                  </Badge>
                  <LocaleSwitcher />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void signOut()}
                  className="w-full justify-start"
                >
                  <LogOut aria-hidden="true" size={17} />
                  {t('admin:logout')}
                </Button>
              </div>
            </div>
          ) : null}
        </header>

        <main className="px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
