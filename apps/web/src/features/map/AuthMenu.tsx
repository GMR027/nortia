import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../auth/AuthContext'

const ghostLinkClass =
  'inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-medium text-map-muted transition-colors hover:bg-map-surface hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'

export function AuthMenu() {
  const { t } = useTranslation('map')
  const { isGuest, user, profile, signOut } = useAuth()
  const navigate = useNavigate()

  if (isGuest) {
    return (
      <div className="flex w-full items-center justify-end gap-0.5">
        <Link to="/login" className={ghostLinkClass}>
          {t('authSignIn')}
        </Link>
        <Link
          to="/register"
          className="inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-mercedes-accent underline decoration-mercedes-accent/40 underline-offset-4 transition-colors hover:decoration-mercedes-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {t('authSignUp')}
        </Link>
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
