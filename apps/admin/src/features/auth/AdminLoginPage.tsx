import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { LoaderCircle, LockKeyhole } from 'lucide-react'
import { LocaleSwitcher } from '@nortia/shared/i18n'
import { Button } from '../../components/ui/button'
import { Card, CardContent } from '../../components/ui/card'
import { Input } from '../../components/ui/input'
import { useAdminAuth } from './AdminAuthContext'

export function AdminLoginPage() {
  const { t } = useTranslation(['admin', 'common'])
  const navigate = useNavigate()
  const {
    profile,
    loading,
    error,
    mfaPending,
    clearError,
    signIn,
    verifyMfa,
    signOut,
  } = useAdminAuth()
  const [code, setCode] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    document.title = t('admin:documentTitle')
  }, [t])

  if (!loading && profile) {
    return <Navigate to="/overview" replace />
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFormError(null)
    clearError()
    setBusy(true)

    try {
      const result = mfaPending
        ? await verifyMfa(code.trim())
        : await signIn(email.trim(), password)
      if (result) {
        setFormError(result)
        return
      }
      setCode('')
      // Si falta el código, la página se queda aquí y lo pide.
      if (mfaPending) navigate('/overview', { replace: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-map-primary px-4 py-10 text-map-text">
      <div className="w-full max-w-md">
        <div className="mb-5 flex items-center justify-between gap-3">
          <p className="flex min-w-0 items-center gap-2.5 text-base font-semibold uppercase tracking-[0.18em] text-mercedes-accent">
            <img
              src="/icons/icon-192.png"
              alt=""
              width={40}
              height={40}
              className="shrink-0 rounded-[22%] shadow-sm"
            />
            <span className="min-w-0 truncate">{t('admin:eyebrow')}</span>
          </p>
          <LocaleSwitcher />
        </div>

        <Card>
          <CardContent>
            <span className="grid size-12 place-items-center rounded-full bg-map-primary text-mercedes-accent">
              <LockKeyhole aria-hidden="true" size={24} />
            </span>
            <h1 className="mt-4 text-title font-semibold leading-tight">
              {t(mfaPending ? 'admin:login.mfaTitle' : 'admin:login.title')}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-map-muted">
              {t(mfaPending ? 'admin:login.mfaSubtitle' : 'admin:login.subtitle')}
            </p>

            <form className="mt-5 grid gap-4" onSubmit={handleSubmit}>
              {error || formError ? (
                <p
                  role="alert"
                  className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger"
                >
                  {t(`admin:${error ?? formError}`)}
                </p>
              ) : null}

              {mfaPending ? (
                <label className="grid gap-1.5">
                  <span className="text-sm font-semibold">
                    {t('admin:login.mfaCode')}
                  </span>
                  <Input
                    key="mfa-code"
                    autoComplete="one-time-code"
                    autoFocus
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                    required
                  />
                </label>
              ) : (
                <>
                  <label className="grid gap-1.5">
                    <span className="text-sm font-semibold">
                      {t('admin:login.email')}
                    </span>
                    <Input
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      required
                    />
                  </label>

                  <label className="grid gap-1.5">
                    <span className="text-sm font-semibold">
                      {t('admin:login.password')}
                    </span>
                    <Input
                      type="password"
                      autoComplete="current-password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      required
                    />
                  </label>
                </>
              )}

              <Button type="submit" disabled={busy} className="mt-2 w-full">
                {busy ? (
                  <LoaderCircle
                    aria-hidden="true"
                    size={18}
                    className="animate-spin"
                  />
                ) : null}
                {busy
                  ? t('admin:login.submitting')
                  : t('admin:login.submit')}
              </Button>
              {mfaPending ? (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => void signOut()}
                >
                  {t('admin:login.mfaCancel')}
                </Button>
              ) : null}
            </form>

            {loading ? (
              <p className="mt-4 text-center text-sm text-map-muted">
                {t('common:loading')}
              </p>
            ) : null}

            <a
              href={import.meta.env.VITE_WEB_URL ?? 'http://localhost:5173'}
              className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-lg text-sm font-semibold text-map-muted underline-offset-4 transition-colors hover:text-map-text hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              {t('admin:login.back')}
            </a>
          </CardContent>
        </Card>
      </div>
    </main>
  )
}
