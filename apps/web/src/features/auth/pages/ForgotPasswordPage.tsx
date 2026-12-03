import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../AuthContext'
import { forgotSchema } from '../schemas'
import { getFieldErrors } from '../formErrors'
import { mapAuthError } from '../authErrors'
import { AuthLayout } from '../AuthLayout'
import { FormField } from '../FormField'
import { AuthSubmitButton } from '../AuthSubmitButton'
import { FormAlert } from '../FormAlert'
import { MailhogLink } from '../MailhogLink'

export function ForgotPasswordPage() {
  const { t } = useTranslation(['auth', 'errors'])
  const { resetPassword } = useAuth()
  const [searchParams] = useSearchParams()

  const [email, setEmail] = useState(searchParams.get('email') ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setServerError(null)

    const parsed = forgotSchema.safeParse({ email })
    if (!parsed.success) {
      setErrors(getFieldErrors(parsed.error))
      return
    }

    setErrors({})
    setLoading(true)

    try {
      const { error } = await resetPassword(parsed.data.email)
      if (error) {
        setServerError(mapAuthError(error))
        return
      }

      setEmail(parsed.data.email)
      setSent(true)
    } finally {
      setLoading(false)
    }
  }

  if (sent) {
    return (
      <AuthLayout title={t('resetSentTitle')} subtitle={t('resetSentBody')}>
        <div className="grid gap-4">
          <p className="text-body leading-relaxed text-map-text">
            {t('verifySentTo', { email })}
          </p>
          <MailhogLink />
          <Link
            to="/login"
            className="inline-flex min-h-12 items-center justify-center rounded-lg border border-map-border bg-map-primary px-5 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {t('backToLogin')}
          </Link>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title={t('resetTitle')}
      subtitle={t('resetSubtitle')}
      footer={
        <Link
          to="/login"
          className="font-semibold text-mercedes-accent underline decoration-mercedes-accent/40 underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {t('backToLogin')}
        </Link>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="grid gap-5">
        {serverError ? <FormAlert message={t(serverError)} /> : null}

        <FormField
          id="forgot-email"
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

        <AuthSubmitButton loading={loading}>
          {loading ? t('sendingReset') : t('sendResetLink')}
        </AuthSubmitButton>
      </form>
    </AuthLayout>
  )
}
