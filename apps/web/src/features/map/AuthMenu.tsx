import { Download } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../auth/AuthContext'
import { useLatestAndroidApk } from '../versions/androidApk'

const ghostLinkClass =
  'inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-medium text-map-muted transition-colors hover:bg-map-surface hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'

export function AuthMenu() {
  const { t } = useTranslation('map')
  const { isGuest, user, profile, signOut } = useAuth()
  const apk = useLatestAndroidApk()
  const navigate = useNavigate()

  if (isGuest) {
    return (
      <div className="grid w-full gap-2">
        <div className="grid grid-cols-2 gap-2">
          <Link
            to="/login"
            className="inline-flex min-h-12 items-center justify-center rounded-xl border border-map-border bg-map-primary px-4 text-sm font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {t('authSignIn')}
          </Link>
          <Link
            to="/register"
            className="inline-flex min-h-12 items-center justify-center rounded-xl bg-mercedes-accent px-4 text-sm font-semibold text-accent-contrast shadow-sm transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {t('authSignUp')}
          </Link>
        </div>
        <a
          href={apk.url}
          download={`nortia-android-${apk.version}-${apk.versionCode}.apk`}
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-map-border bg-map-primary px-4 text-sm font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <Download
            aria-hidden="true"
            size={18}
            className="text-mercedes-accent"
          />
          {t('downloadApk')}
        </a>
      </div>
    )
  }

  const name = profile?.display_name?.trim() || user?.email || ''

  const handleSignOut = async () => {
    await signOut()
    navigate('/map', { replace: true })
  }

  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
      <span className="min-w-0 max-w-full truncate text-sm text-map-muted">
        {t('greeting', { name })}
      </span>
      <div className="flex items-center gap-0.5">
        <Link to="/settings/profile" className={ghostLinkClass}>
          {t('settings')}
        </Link>
        <button
          type="button"
          className={ghostLinkClass}
          onClick={() => void handleSignOut()}
        >
          {t('authSignOut')}
        </button>
      </div>
    </div>
  )
}
