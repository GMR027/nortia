import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../AuthContext'
import { AuthLayout } from '../AuthLayout'
import { AuthSubmitButton } from '../AuthSubmitButton'
import { MailhogLink } from '../MailhogLink'
import { FullPageLoading } from '../../../components/FullPageLoading'
import { mapAuthError } from '../authErrors'

type VerifyState = { email?: string } | null

export function VerifyPage() {
  const { t } = useTranslation(['auth', 'errors'])
  const { loading, session, isVerified, profile, user, resendVerification } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()

  const state = location.state as VerifyState
  const email = searchParams.get('email') ?? state?.email ?? user?.email ?? ''

  const [resending, setResending] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  const hashError =
    typeof window !== 'undefined' && window.location.hash.includes('error=')

  useEffect(() => {
    if (loading) return
    if (session && isVerified) {
      navigate(profile?.onboarded_at ? '/map' : '/onboarding', { replace: true })
    }
  }, [loading, session, isVerified, profile?.onboarded_at, navigate])

  const handleResend = async () => {
    if (!email) return
    setMessage(null)
    setResending(true)

    try {
      const { error } = await resendVerification(email)
      setMessage(error ? mapAuthError(error) : 'auth:resendSent')
    } finally {
      setResending(false)
    }
  }

  if (loading) return <FullPageLoading />

  return (
    <AuthLayout
      title={hashError ? t('verifyExpired') : t('verifyTitle')}
      subtitle={hashError ? t('verifyError') : t('verifyBody')}
    >
      <div className="grid gap-4">
        {email ? (
          <p className="text-body leading-relaxed text-map-text">
            {t('verifySentTo', { email })}
          </p>
        ) : null}

        <p className="text-base leading-relaxed text-map-muted">{t('verifyHint')}</p>

        {message ? (
          <p
            role="status"
            className={`rounded-lg border px-3 py-2 text-base leading-snug ${
              message.startsWith('errors:')
                ? 'border-danger/40 bg-danger/10 text-danger'
                : 'border-success/40 bg-success/10 text-success'
            }`}
          >
            {t(message)}
          </p>
        ) : null}

        <AuthSubmitButton
          type="button"
          loading={resending}
          disabled={!email}
          onClick={() => void handleResend()}
        >
          {resending ? t('sendingReset') : t('resendVerification')}
        </AuthSubmitButton>

        <MailhogLink />

        <Link
          to="/map"
          className="inline-flex min-h-12 items-center justify-center rounded-lg border border-map-border bg-map-primary px-5 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {t('goToMap')}
        </Link>
      </div>
    </AuthLayout>
  )
}
