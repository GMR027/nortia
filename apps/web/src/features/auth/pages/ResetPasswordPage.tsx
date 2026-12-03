import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../AuthContext'
import { resetSchema } from '../schemas'
import { getFieldErrors } from '../formErrors'
import { mapAuthError } from '../authErrors'
import { AuthLayout } from '../AuthLayout'
import { PasswordField } from '../PasswordField'
import { AuthSubmitButton } from '../AuthSubmitButton'
import { FormAlert } from '../FormAlert'
import { FullPageLoading } from '../../../components/FullPageLoading'

export function ResetPasswordPage() {
  const { t } = useTranslation(['auth', 'errors'])
  const { loading, session, updatePassword, signOut } = useAuth()
  const navigate = useNavigate()

  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setServerError(null)

    const parsed = resetSchema.safeParse({ password })
    if (!parsed.success) {
      setErrors(getFieldErrors(parsed.error))
      return
    }

    setErrors({})
    setSaving(true)

    try {
      const { error } = await updatePassword(parsed.data.password)
      if (error) {
        setServerError(mapAuthError(error))
        return
      }

      await signOut()
      navigate('/login?reset=1', { replace: true })
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <FullPageLoading />

  if (!session) {
    return (
      <AuthLayout title={t('resetExpiredTitle')} subtitle={t('resetExpiredBody')}>
        <Link
          to="/forgot-password"
          className="inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {t('requestNewLink')}
        </Link>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title={t('newPasswordTitle')}
      subtitle={t('newPasswordSubtitle')}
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

        <PasswordField
          id="reset-password"
          label={t('passwordLabel')}
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          placeholder={t('passwordPlaceholder')}
          error={errors.password ? t(errors.password) : undefined}
          hint={t('passwordHint')}
          disabled={saving}
        />

        <AuthSubmitButton loading={saving}>
          {saving ? t('savingNewPassword') : t('saveNewPassword')}
        </AuthSubmitButton>
      </form>
    </AuthLayout>
  )
}
