import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { normalizeLocale } from '@nortia/shared/i18n'
import { useAuth } from '../AuthContext'
import { registerSchema } from '../schemas'
import { getFieldErrors } from '../formErrors'
import { mapAuthError } from '../authErrors'
import { AuthLayout } from '../AuthLayout'
import { FormField } from '../FormField'
import { PasswordField } from '../PasswordField'
import { AuthSubmitButton } from '../AuthSubmitButton'
import { FormAlert } from '../FormAlert'

const linkClass =
  'inline-flex min-h-12 items-center justify-center rounded-lg border border-map-border bg-map-primary px-5 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'

export function RegisterPage() {
  const { t, i18n } = useTranslation(['auth', 'errors'])
  const { signUp } = useAuth()
  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [emailExists, setEmailExists] = useState(false)
  const [acceptedLegal, setAcceptedLegal] = useState(false)
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setServerError(null)
    setEmailExists(false)

    const parsed = registerSchema.safeParse({ email, password })
    if (!parsed.success) {
      setErrors(getFieldErrors(parsed.error))
      return
    }

    setErrors({})
    if (!acceptedLegal) {
      setErrors({ legal: 'legalAcceptRequired' })
      return
    }

    setLoading(true)

    try {
      const result = await signUp(
        parsed.data.email,
        parsed.data.password,
        normalizeLocale(i18n.resolvedLanguage ?? i18n.language),
        acceptedLegal,
      )

      if (result.error) {
        const key = mapAuthError(result.error)
        if (key === 'errors:authEmailExists') {
          setEmailExists(true)
        } else {
          setServerError(key)
        }
        return
      }

      if (result.user?.identities && result.user.identities.length === 0) {
        setEmailExists(true)
        return
      }

      if (result.session) {
        navigate('/onboarding', { replace: true })
        return
      }

      navigate(`/verify?email=${encodeURIComponent(parsed.data.email)}`, { replace: true })
    } finally {
      setLoading(false)
    }
  }

  if (emailExists) {
    return (
      <AuthLayout title={t('emailExistsTitle')} subtitle={t('emailExistsBody')}>
        <div className="grid gap-3">
          <Link to="/login" className={linkClass}>
            {t('goToLogin')}
          </Link>
          <Link
            to={`/forgot-password?email=${encodeURIComponent(email)}`}
            className={linkClass}
          >
            {t('recoverPassword')}
          </Link>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title={t('signUpTitle')}
      subtitle={t('signUpSubtitle')}
      footer={
        <span>
          {t('alreadyHaveAccount')}{' '}
          <Link
            to="/login"
            className="font-semibold text-mercedes-accent underline decoration-mercedes-accent/40 underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {t('goToSignIn')}
          </Link>
        </span>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="grid gap-5">
        {serverError ? <FormAlert message={t(serverError)} /> : null}

        <FormField
          id="register-email"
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
          id="register-password"
          label={t('passwordLabel')}
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          placeholder={t('passwordPlaceholder')}
          error={errors.password ? t(errors.password) : undefined}
          hint={t('passwordHint')}
          disabled={loading}
        />

        <div className="grid gap-2 rounded-xl border border-map-border bg-map-primary/50 p-3">
          <label className="flex min-h-11 cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={acceptedLegal}
              onChange={(event) => {
                setAcceptedLegal(event.target.checked)
                if (event.target.checked) {
                  setErrors((current) => {
                    const next = { ...current }
                    delete next.legal
                    return next
                  })
                }
              }}
              disabled={loading}
              className="mt-1 size-5 shrink-0 accent-mercedes-accent"
            />
            <span className="text-sm leading-relaxed text-map-text">
              {t('legalAcceptPrefix')}
            </span>
          </label>
          <p className="flex flex-wrap gap-x-2 gap-y-1 text-sm text-map-muted">
            <a href="/legal/terms" target="_blank" rel="noreferrer" className="font-semibold text-mercedes-accent underline decoration-mercedes-accent/40 underline-offset-4 hover:decoration-mercedes-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
              {t('legalTerms')}
            </a>
            <span aria-hidden="true">·</span>
            <a href="/legal/privacy" target="_blank" rel="noreferrer" className="font-semibold text-mercedes-accent underline decoration-mercedes-accent/40 underline-offset-4 hover:decoration-mercedes-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
              {t('legalPrivacy')}
            </a>
            <span aria-hidden="true">·</span>
            <a href="/legal/cookies" target="_blank" rel="noreferrer" className="font-semibold text-mercedes-accent underline decoration-mercedes-accent/40 underline-offset-4 hover:decoration-mercedes-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
              {t('legalCookies')}
            </a>
            <span aria-hidden="true">·</span>
            <a href="/legal/legal-notice" target="_blank" rel="noreferrer" className="font-semibold text-mercedes-accent underline decoration-mercedes-accent/40 underline-offset-4 hover:decoration-mercedes-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
              {t('legalNotice')}
            </a>
          </p>
          {errors.legal ? (
            <p role="alert" className="text-sm leading-snug text-danger">
              {t(errors.legal)}
            </p>
          ) : null}
        </div>

        <AuthSubmitButton loading={loading}>
          {loading ? t('creatingAccount') : t('createAccount')}
        </AuthSubmitButton>
      </form>
    </AuthLayout>
  )
}
