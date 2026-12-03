import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../auth/AuthContext'

const secondaryLinkClass =
  'inline-flex min-h-11 items-center justify-center rounded-lg border border-map-border bg-map-primary px-4 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'

const textLinkClass =
  'inline-flex min-h-11 items-center px-2 text-base font-semibold text-mercedes-accent underline decoration-mercedes-accent/40 underline-offset-4 transition-colors hover:decoration-mercedes-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'

export function AuthMenu() {
  const { t } = useTranslation('map')
  const { isGuest, user, profile, signOut } = useAuth()
  const navigate = useNavigate()

  if (isGuest) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Link to="/login" className={secondaryLinkClass}>
          {t('authSignIn')}
        </Link>
        <Link to="/register" className={textLinkClass}>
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
    <div className="flex flex-wrap items-center gap-2">
      <span className="max-w-[14rem] truncate text-base text-map-muted">
        {t('greeting', { name })}
      </span>
      <Link to="/settings/security" className={textLinkClass}>
        {t('securitySettings')}
      </Link>
      <button type="button" className={secondaryLinkClass} onClick={() => void handleSignOut()}>
        {t('authSignOut')}
      </button>
    </div>
  )
}
