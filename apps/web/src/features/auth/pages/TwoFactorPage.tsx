import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../AuthContext'
import { mapAuthError } from '../authErrors'
import { AuthLayout } from '../AuthLayout'
import { AuthSubmitButton } from '../AuthSubmitButton'
import { FormAlert } from '../FormAlert'
import { FormField } from '../FormField'
import { MailhogLink } from '../MailhogLink'
import { FullPageLoading } from '../../../components/FullPageLoading'

export function TwoFactorPage() {
  const { t } = useTranslation(['auth', 'errors'])
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()

  const {
    loading,
    session,
    profile,
    requiresTotp,
    factors,
    verifyTotp,
    verifyRecoveryCode,
    verifyEmailOtp,
    sendEmailOtp,
    discardLocalSession,
    refreshProfile,
  } = useAuth()

  const method = searchParams.get('method') === 'email' ? 'email' : 'totp'
  const email = searchParams.get('email') ?? ''
  const verifiedFactor = factors.find((factor) => factor.status === 'verified')

  const [code, setCode] = useState('')
  const [backupMode, setBackupMode] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [loadingCode, setLoadingCode] = useState(false)
  const [resending, setResending] = useState(false)

  if (loading) return <FullPageLoading />

  if (method === 'email' && !email) {
    return <Navigate to="/login" replace />
  }

  if (method === 'totp' && !session) {
    return <Navigate to="/login" replace />
  }

  if (session && !requiresTotp && (method === 'totp' || profile)) {
    return <Navigate to={profile?.onboarded_at ? '/map' : '/onboarding'} replace />
  }

  const goToNextStep = (onboardedAt: string | null | undefined) => {
    navigate(onboardedAt ? '/map' : '/onboarding', { replace: true })
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setServerError(null)
    setNotice(null)

    if (code.trim().length < 4) {
      setServerError('errors:authInvalidCode')
      return
    }

    setLoadingCode(true)

    try {
      if (backupMode) {
        const { error } = await verifyRecoveryCode(code.trim())
        if (error) {
          setServerError(mapAuthError(error))
          return
        }

        const nextProfile = await refreshProfile()
        goToNextStep(nextProfile?.onboarded_at)
        return
      }

      if (method === 'email') {
        const result = await verifyEmailOtp(email, code.trim())
        if (result.error) {
          setServerError(mapAuthError(result.error))
          return
        }

        goToNextStep(result.profile?.onboarded_at)
        return
      }

      if (!verifiedFactor) {
        setServerError('errors:authMfaUnavailable')
        return
      }

      const { error } = await verifyTotp(verifiedFactor.id, code.trim())
      if (error) {
        setServerError(mapAuthError(error))
        return
      }

      const nextProfile = await refreshProfile()
      goToNextStep(nextProfile?.onboarded_at)
    } finally {
      setLoadingCode(false)
    }
  }

  const handleResend = async () => {
    setServerError(null)
    setNotice(null)
    setResending(true)

    try {
      const { error } = await sendEmailOtp(email)
      setNotice(error ? mapAuthError(error) : 'auth:codeSent')
    } finally {
      setResending(false)
    }
  }

  const handleBackToLogin = async () => {
    await discardLocalSession()
    navigate('/login', { replace: true })
  }

  const isEmail = method === 'email'
  const subtitle = isEmail
    ? t('twoFactorEmailSubtitle', { email })
    : backupMode
      ? t('twoFactorRecoveryHint')
      : t('twoFactorTotpSubtitle')

  return (
    <AuthLayout title={t('twoFactorTitle')} subtitle={subtitle}>
      <form onSubmit={handleSubmit} noValidate className="grid gap-5">
        {serverError ? <FormAlert message={t(serverError)} /> : null}
        {notice ? (
          <p
            role="status"
            className="rounded-lg border border-success/40 bg-success/10 px-3 py-2 text-base leading-snug text-success"
          >
            {t(notice)}
          </p>
        ) : null}

        <FormField
          id="two-factor-code"
          label={backupMode ? t('backupCodeLabel') : t('codeLabel')}
          value={code}
          onChange={setCode}
          autoComplete="one-time-code"
          placeholder={backupMode ? t('backupCodePlaceholder') : t('codePlaceholder')}
          inputMode={backupMode ? 'text' : 'numeric'}
          maxLength={backupMode ? 40 : 6}
          hint={
            backupMode
              ? t('twoFactorRecoveryHint')
              : isEmail
                ? t('twoFactorEmailHint')
                : t('twoFactorTotpHint')
          }
          disabled={loadingCode}
        />

        <AuthSubmitButton loading={loadingCode}>
          {loadingCode
            ? backupMode
              ? t('verifyingBackupCode')
              : t('verifyingCode')
            : backupMode
              ? t('verifyBackupCode')
              : t('verifyCode')}
        </AuthSubmitButton>

        {isEmail && !backupMode ? (
          <button
            type="button"
            onClick={() => void handleResend()}
            disabled={resending}
            className="min-h-12 rounded-lg border border-map-border bg-map-primary px-5 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60"
          >
            {resending ? t('resendingCode') : t('resendCode')}
          </button>
        ) : null}

        <button
          type="button"
          onClick={() => {
            setBackupMode((current) => !current)
            setCode('')
            setServerError(null)
            setNotice(null)
          }}
          className="min-h-11 text-base font-semibold text-mercedes-accent underline decoration-mercedes-accent/40 underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {backupMode ? t('useAppCode') : t('useBackupCode')}
        </button>

        {isEmail ? <MailhogLink className="text-center" /> : null}

        <button
          type="button"
          onClick={() => void handleBackToLogin()}
          className="min-h-11 text-base text-map-muted underline decoration-map-muted/40 underline-offset-4 transition-colors hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {t('backToLogin')}
        </button>
      </form>
    </AuthLayout>
  )
}
