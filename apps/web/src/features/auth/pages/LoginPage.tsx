import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../AuthContext'
import { loginSchema } from '../schemas'
import { getFieldErrors } from '../formErrors'
import { mapAuthError } from '../authErrors'
import { AuthLayout } from '../AuthLayout'
import { FormField } from '../FormField'
import { PasswordField } from '../PasswordField'
import { AuthSubmitButton } from '../AuthSubmitButton'
import { FormAlert } from '../FormAlert'
import { MailhogLink } from '../MailhogLink'

export function LoginPage() {
  const { t } = useTranslation(['auth', 'errors'])
  const {
    signIn,
    resendVerification,
    discardLocalSession,
    sendEmailOtp,
  } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [emailNotConfirmed, setEmailNotConfirmed] = useState(false)
  const [resending, setResending] = useState(false)
  const [resendMessage, setResendMessage] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const resetSuccess = searchParams.get('reset') === '1'
  const [authNotice] = useState<string | null>(() =>
    typeof window !== 'undefined'
      ? window.sessionStorage.getItem('nortia.authNotice')
      : null,
  )
  const allSessionsClosed =
    searchParams.get('allSessions') === '1' || authNotice === 'allSessions'
  const accountDeleted =
    searchParams.get('accountDeleted') === '1' || authNotice === 'accountDeleted'

  useEffect(() => {
    if (authNotice) window.sessionStorage.removeItem('nortia.authNotice')
  }, [authNotice])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setServerError(null)

    const parsed = loginSchema.safeParse({ email, password })
    if (!parsed.success) {
      setErrors(getFieldErrors(parsed.error))
      return
    }

    setErrors({})
    setLoading(true)

    try {
      const result = await signIn(parsed.data.email, parsed.data.password)

      if (result.error) {
        const key = mapAuthError(result.error)
        if (key === 'errors:authEmailNotConfirmed') {
          setEmailNotConfirmed(true)
        } else {
          setServerError(key)
        }
        return
      }

      if (result.twoFactorMethod === 'email') {
        await discardLocalSession()
        const { error: codeError } = await sendEmailOtp(parsed.data.email)

        if (codeError) {
          setServerError(mapAuthError(codeError))
          return
        }

        navigate(
          `/login/2fa?method=email&email=${encodeURIComponent(parsed.data.email)}`,
          { replace: true },
        )
        return
      }

      if (result.requiresTotp) {
        navigate('/login/2fa?method=totp', { replace: true })
        return
      }

      navigate(result.profile?.onboarded_at ? '/map' : '/onboarding', { replace: true })
    } finally {
      setLoading(false)
    }
  }

  const handleResend = async () => {
    setResendMessage(null)
    setResending(true)

    try {
      const { error } = await resendVerification(email)
      setResendMessage(error ? mapAuthError(error) : 'auth:resendSent')
    } finally {
      setResending(false)
    }
  }

  if (emailNotConfirmed) {
    return (
      <AuthLayout title={t('emailNotConfirmedTitle')} subtitle={t('emailNotConfirmedBody')}>
        <div className="grid gap-4">
          {resendMessage ? (
            <p
              role="status"
              className={`rounded-lg border px-3 py-2 text-base leading-snug ${
                resendMessage.startsWith('errors:')
                  ? 'border-danger/40 bg-danger/10 text-danger'
                  : 'border-success/40 bg-success/10 text-success'
              }`}
            >
              {t(resendMessage)}
            </p>
          ) : null}

          <AuthSubmitButton
            type="button"
            loading={resending}
            onClick={() => void handleResend()}
          >
            {resending ? t('sendingReset') : t('resendVerification')}
          </AuthSubmitButton>

          <MailhogLink />

          <button
            type="button"
            onClick={() => setEmailNotConfirmed(false)}
            className="min-h-12 rounded-lg border border-map-border bg-map-primary px-5 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {t('backToLogin')}
          </button>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title={t('signInTitle')}
      subtitle={t('signInSubtitle')}
      footer={
        <span>
          {t('needAccount')}{' '}
          <Link
            to="/register"
            className="font-semibold text-mercedes-accent underline decoration-mercedes-accent/40 underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {t('goToSignUp')}
          </Link>
        </span>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="grid gap-5">
        {resetSuccess || allSessionsClosed || accountDeleted ? (
          <p
            role="status"
            className="rounded-lg border border-success/40 bg-success/10 px-3 py-2 text-base leading-snug text-success"
          >
            {accountDeleted
              ? t('accountDeleted')
              : resetSuccess
                ? t('passwordUpdated')
                : t('allSessionsClosed')}
          </p>
        ) : null}

        {serverError ? <FormAlert message={t(serverError)} /> : null}

        <FormField
          id="login-email"
          label={t('emailLabel')}
          type="email"
          value={email}
          onChange={setEmail}
          autoComplete="email"
          placeholder={t('emailPlaceholder')}
          error={errors.email ? t(errors.email) : undefined}
          inputMode="email"
          disabled={loading}
        />

        <PasswordField
          id="login-password"
          label={t('passwordLabel')}
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
          placeholder={t('passwordPlaceholder')}
          error={errors.password ? t(errors.password) : undefined}
          disabled={loading}
        />

        <div className="flex justify-end">
          <Link
            to={`/forgot-password${email ? `?email=${encodeURIComponent(email)}` : ''}`}
            className="text-base text-map-muted underline decoration-map-muted/40 underline-offset-4 transition-colors hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {t('forgotPasswordLink')}
          </Link>
        </div>

        <AuthSubmitButton loading={loading}>
          {loading ? t('signingIn') : t('signIn')}
        </AuthSubmitButton>
      </form>
    </AuthLayout>
  )
}
