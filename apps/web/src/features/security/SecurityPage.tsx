import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { useAuth } from '../auth/AuthContext'
import { mapAuthError } from '../auth/authErrors'
import { FormAlert } from '../auth/FormAlert'
import { FormField } from '../auth/FormField'
import { MailhogLink } from '../auth/MailhogLink'
import { SettingsNav } from '../settings/SettingsNav'
import type { SessionInfo, TotpEnrollment } from '../auth/types'

const primaryButtonClass =
  'min-h-12 rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

const secondaryButtonClass =
  'min-h-12 rounded-lg border border-map-border bg-map-primary px-5 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

const dangerButtonClass =
  'min-h-12 rounded-lg border border-danger/60 bg-danger/10 px-5 text-base font-semibold text-danger transition-colors hover:bg-danger/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

const textButtonClass =
  'min-h-11 text-base font-semibold text-mercedes-accent underline decoration-mercedes-accent/40 underline-offset-4 transition-colors hover:decoration-mercedes-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

type Panel = 'idle' | 'email' | 'totp' | 'backup'
type ConfirmKind =
  | 'disable-email'
  | 'disable-totp'
  | 'switch-email'
  | 'close-sessions'

function Section({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
      <h2 className="text-title font-semibold leading-tight">{title}</h2>
      {description ? (
        <p className="mt-2 text-body leading-relaxed text-map-muted">{description}</p>
      ) : null}
      <div className="mt-5">{children}</div>
    </section>
  )
}

function StatusBadge({ active, label }: { active: boolean; label: string }) {
  return (
    <span
      className={`inline-flex min-h-8 items-center rounded-full border px-3 text-base font-semibold ${
        active
          ? 'border-success/50 bg-success/10 text-success'
          : 'border-map-border bg-map-primary text-map-muted'
      }`}
    >
      {label}
    </span>
  )
}

function ConfirmDialog({
  title,
  body,
  confirmLabel,
  busy,
  onConfirm,
  onCancel,
}: {
  title: string
  body: string
  confirmLabel: string
  busy: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  const { t } = useTranslation('common')

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onCancel()
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [busy, onCancel])

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-map-ink/80 px-5 py-10">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="security-confirm-title"
        className="w-full max-w-md rounded-2xl border border-map-border bg-map-elevated p-6 text-map-text shadow-panel"
      >
        <h2 id="security-confirm-title" className="text-title font-semibold leading-tight">
          {title}
        </h2>
        <p className="mt-3 text-body leading-relaxed text-map-muted">{body}</p>
        <div className="mt-6 grid gap-3">
          <button
            type="button"
            className={dangerButtonClass}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? t('loading') : confirmLabel}
          </button>
          <button
            type="button"
            className={secondaryButtonClass}
            onClick={onCancel}
            disabled={busy}
          >
            {t('cancel')}
          </button>
        </div>
      </section>
    </div>
  )
}

function TotpConfirmDialog({
  title,
  body,
  confirmLabel,
  onConfirm,
  onCancel,
}: {
  title: string
  body: string
  confirmLabel: string
  onConfirm: (code: string) => Promise<string | null>
  onCancel: () => void
}) {
  const { t } = useTranslation(['settings', 'auth', 'common', 'errors'])
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onCancel()
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [busy, onCancel])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)

    if (code.trim().length !== 6) {
      setError('errors:authInvalidCode')
      return
    }

    setBusy(true)
    const nextError = await onConfirm(code.trim())

    if (nextError) {
      setError(nextError)
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-map-ink/80 px-5 py-10">
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-labelledby="totp-confirm-title"
        className="w-full max-w-md rounded-2xl border border-map-border bg-map-elevated p-6 text-map-text shadow-panel"
      >
        <h2 id="totp-confirm-title" className="text-title font-semibold leading-tight">
          {title}
        </h2>
        <p className="mt-3 text-body leading-relaxed text-map-muted">{body}</p>

        <div className="mt-5 grid gap-4">
          {error ? <FormAlert message={t(error)} /> : null}
          <FormField
            id="security-confirm-totp"
            label={t('settings:confirmTotpCodeLabel')}
            value={code}
            onChange={setCode}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder={t('auth:codePlaceholder')}
            disabled={busy}
          />
          <button type="submit" className={primaryButtonClass} disabled={busy}>
            {busy ? t('common:loading') : confirmLabel}
          </button>
          <button
            type="button"
            className={secondaryButtonClass}
            onClick={onCancel}
            disabled={busy}
          >
            {t('common:cancel')}
          </button>
        </div>
      </form>
    </div>
  )
}

function BackupCodesPanel({
  codes,
  onCopy,
  onDownload,
  onDone,
  copied,
}: {
  codes: string[]
  onCopy: () => void
  onDownload: () => void
  onDone: () => void
  copied: boolean
}) {
  const { t } = useTranslation(['settings', 'common'])

  return (
    <Section title={t('settings:backupTitle')} description={t('settings:backupBody')}>
      <div className="grid gap-3 sm:grid-cols-2">
        {codes.map((code) => (
          <code
            key={code}
            className="rounded-lg border border-map-border bg-map-primary px-4 py-3 text-center font-mono text-body tracking-wider text-map-text"
          >
            {code}
          </code>
        ))}
      </div>

      <p className="mt-4 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-base leading-snug text-warning">
        {t('settings:backupWarning')}
      </p>

      <div className="mt-5 flex flex-wrap gap-3">
        <button type="button" className={secondaryButtonClass} onClick={onCopy}>
          {copied ? t('settings:codesCopied') : t('settings:copyCodes')}
        </button>
        <button type="button" className={secondaryButtonClass} onClick={onDownload}>
          {t('settings:downloadCodes')}
        </button>
      </div>

      <button type="button" className={`${primaryButtonClass} mt-4 w-full`} onClick={onDone}>
        {t('settings:savedCodes')}
      </button>
    </Section>
  )
}

function describeDevice(userAgent: string | null, t: TFunction): string {
  if (!userAgent) return t('unknownDevice')

  const browser =
    /Edg\//.test(userAgent)
      ? 'Edge'
      : /Firefox\//.test(userAgent)
        ? 'Firefox'
        : /Chrome\//.test(userAgent)
          ? 'Chrome'
          : /Safari\//.test(userAgent)
            ? 'Safari'
            : null

  const system =
    /Android/.test(userAgent)
      ? 'Android'
      : /iPhone|iPad/.test(userAgent)
        ? 'iOS'
        : /Windows/.test(userAgent)
          ? 'Windows'
          : /Mac OS X/.test(userAgent)
            ? 'macOS'
            : /Linux/.test(userAgent)
              ? 'Linux'
              : null

  if (browser && system) return t('deviceName', { browser, system })
  if (browser) return browser
  if (system) return system
  return t('unknownDevice')
}

export function SecurityPage() {
  const { t, i18n } = useTranslation(['settings', 'auth', 'common', 'errors'])
  const {
    user,
    twoFactorMethod,
    factors,
    hasRecoveryCodes,
    enrollTotp,
    verifyTotp,
    unenrollTotp,
    generateRecoveryCodes,
    regenerateRecoveryCodes,
    unenrollRecoveryCodes,
    getRecoveryCodesStatus,
    verifyEmailOtp,
    sendEmailOtp,
    setTwoFactorMethod,
    listSessions,
    signOutEverywhere,
  } = useAuth()
  const navigate = useNavigate()

  const [panel, setPanel] = useState<Panel>('idle')
  const [enrollment, setEnrollment] = useState<TotpEnrollment | null>(null)
  const [totpCode, setTotpCode] = useState('')
  const [emailCode, setEmailCode] = useState('')
  const [backupCodes, setBackupCodes] = useState<string[]>([])
  const [copied, setCopied] = useState(false)
  const [recoveryStatus, setRecoveryStatus] = useState<{
    remaining: number
    total: number
  } | null>(null)
  const [sessions, setSessions] = useState<SessionInfo[]>([])
  const [sessionsLoading, setSessionsLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<ConfirmKind | null>(null)

  const email = user?.email ?? ''

  const loadSessions = useCallback(async () => {
    setSessionsLoading(true)
    const result = await listSessions()
    setSessions(result.sessions)
    setSessionsLoading(false)
  }, [listSessions])

  const loadRecoveryStatus = useCallback(async () => {
    if (twoFactorMethod !== 'totp' || !hasRecoveryCodes) {
      setRecoveryStatus(null)
      return
    }

    const result = await getRecoveryCodesStatus()
    if (!result.error) {
      setRecoveryStatus({ remaining: result.remaining, total: result.total })
    }
  }, [getRecoveryCodesStatus, hasRecoveryCodes, twoFactorMethod])

  useEffect(() => {
    void loadSessions()
  }, [loadSessions])

  useEffect(() => {
    void loadRecoveryStatus()
  }, [loadRecoveryStatus])

  const resetMessages = () => {
    setError(null)
    setNotice(null)
  }

  const openEmailPanel = async (): Promise<string | null> => {
    const { error: sendError } = await sendEmailOtp(email)
    if (sendError) return mapAuthError(sendError)

    setEmailCode('')
    setPanel('email')
    setNotice('codeSent')
    return null
  }

  const handleEnableEmail = async () => {
    resetMessages()
    setBusy(true)

    try {
      const sendError = await openEmailPanel()
      if (sendError) setError(sendError)
    } finally {
      setBusy(false)
    }
  }

  const handleTotpRemoval = async (
    code: string,
    kind: 'disable-totp' | 'switch-email',
  ): Promise<string | null> => {
    const factor = factors.find((item) => item.status === 'verified')
    if (!factor) return 'errors:authMfaUnavailable'

    setBusy(true)

    try {
      let codesDeleted = false
      let removed = false
      let unenrollError: { message: string; code?: string | null } | null = null

      for (let attempt = 0; attempt < 4; attempt += 1) {
        const result = await unenrollTotp(factor.id)

        if (!result.error) {
          removed = true
          break
        }

        const soleFactor =
          result.error.code === 'mfa_recovery_codes_sole_factor' ||
          result.error.message.toLowerCase().includes('recovery codes cannot be the only')

        if (soleFactor && !codesDeleted) {
          const { error: codesError } = await unenrollRecoveryCodes()
          if (codesError && codesError.code !== 'mfa_factor_not_found') {
            return mapAuthError(codesError)
          }

          codesDeleted = true
          const reauth = await verifyTotp(factor.id, code)
          if (reauth.error) return mapAuthError(reauth.error)
          continue
        }

        const insufficientAal =
          result.error.code === 'insufficient_aal' ||
          result.error.message.toLowerCase().includes('aal2 required')

        if (insufficientAal) {
          const reauth = await verifyTotp(factor.id, code)
          if (reauth.error) return mapAuthError(reauth.error)
          continue
        }

        unenrollError = result.error
        break
      }

      if (!removed) {
        return mapAuthError(
          unenrollError ?? { message: 'No pudimos desactivar la app de autenticación.' },
        )
      }

      const { error: methodError } = await setTwoFactorMethod('none')
      if (methodError) return mapAuthError(methodError)

      setRecoveryStatus(null)
      setConfirm(null)

      if (kind === 'switch-email') {
        const sendError = await openEmailPanel()
        if (sendError) setError(sendError)
      } else {
        setPanel('idle')
        setNotice('protectionDisabled')
      }

      return null
    } finally {
      setBusy(false)
    }
  }

  const requestEmailSetup = () => {
    if (twoFactorMethod === 'totp') {
      setConfirm('switch-email')
      return
    }

    void handleEnableEmail()
  }

  const handleVerifyEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    resetMessages()

    if (emailCode.trim().length !== 6) {
      setError('errors:authInvalidCode')
      return
    }

    setBusy(true)

    try {
      const result = await verifyEmailOtp(email, emailCode.trim())
      if (result.error) {
        setError(mapAuthError(result.error))
        return
      }

      const { error: methodError } = await setTwoFactorMethod('email')
      if (methodError) {
        setError(mapAuthError(methodError))
        return
      }

      setPanel('idle')
      setNotice('emailEnabled')
      await loadSessions()
    } finally {
      setBusy(false)
    }
  }

  const handleDisableEmail = async () => {
    resetMessages()
    setBusy(true)

    try {
      const { error: methodError } = await setTwoFactorMethod('none')
      if (methodError) {
        setError(mapAuthError(methodError))
        return
      }

      setPanel('idle')
      setNotice('protectionDisabled')
    } finally {
      setBusy(false)
      setConfirm(null)
    }
  }

  const handleStartTotp = async () => {
    resetMessages()
    setBusy(true)

    try {
      const result = await enrollTotp()
      if (result.error || !result.enrollment) {
        setError(result.error ? mapAuthError(result.error) : 'errors:authMfaUnavailable')
        return
      }

      setEnrollment(result.enrollment)
      setTotpCode('')
      setPanel('totp')
    } finally {
      setBusy(false)
    }
  }

  const handleVerifyTotp = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    resetMessages()

    if (!enrollment || totpCode.trim().length !== 6) {
      setError('errors:authInvalidCode')
      return
    }

    setBusy(true)

    try {
      const { error: verifyError } = await verifyTotp(
        enrollment.factorId,
        totpCode.trim(),
      )

      if (verifyError) {
        setError(mapAuthError(verifyError))
        return
      }

      const { error: methodError } = await setTwoFactorMethod('totp')
      if (methodError) {
        setError(mapAuthError(methodError))
        return
      }

      setEnrollment(null)
      setPanel('idle')
      setNotice('totpEnabled')

      const codesResult = await generateRecoveryCodes()
      if (codesResult.error) {
        setError(mapAuthError(codesResult.error))
        return
      }

      setBackupCodes(codesResult.codes)
      setRecoveryStatus({
        remaining: codesResult.codes.length,
        total: codesResult.codes.length,
      })
      setCopied(false)
      setPanel('backup')
    } finally {
      setBusy(false)
    }
  }

  const cancelTotpSetup = async () => {
    if (enrollment) {
      await unenrollTotp(enrollment.factorId)
    }
    setEnrollment(null)
    setTotpCode('')
    setPanel('idle')
    resetMessages()
  }

  const handleGenerateCodes = async (regenerate: boolean) => {
    resetMessages()
    setBusy(true)

    try {
      let result = regenerate
        ? await regenerateRecoveryCodes()
        : await generateRecoveryCodes()

      if (!regenerate && result.error?.code === 'mfa_verified_factor_exists') {
        result = await regenerateRecoveryCodes()
      }

      if (result.error) {
        setError(mapAuthError(result.error))
        return
      }

      setBackupCodes(result.codes)
      setRecoveryStatus({
        remaining: result.codes.length,
        total: result.codes.length,
      })
      setCopied(false)
      setPanel('backup')
    } finally {
      setBusy(false)
    }
  }

  const handleCopyCodes = async () => {
    try {
      await navigator.clipboard.writeText(backupCodes.join('\n'))
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  const handleDownloadCodes = () => {
    const blob = new Blob([backupCodes.join('\n')], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'nortia-codigos-respaldo.txt'
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const handleCloseAllSessions = async () => {
    setBusy(true)
    window.sessionStorage.setItem('nortia.authNotice', 'allSessions')
    const { error: signOutError } = await signOutEverywhere()
    setBusy(false)
    setConfirm(null)

    if (signOutError) {
      window.sessionStorage.removeItem('nortia.authNotice')
      setError(mapAuthError(signOutError))
      return
    }

    navigate('/login', { replace: true })
  }

  const confirmContent = useMemo(() => {
    if (confirm === 'disable-email') {
      return {
        title: t('settings:deactivate') + ' · ' + t('settings:twoFactorEmail'),
        body: t('settings:disableWarning'),
        label: t('settings:deactivate'),
        action: () => void handleDisableEmail(),
      }
    }

    return {
      title: t('settings:closeAllTitle'),
      body: t('settings:closeAllBody'),
      label: t('settings:confirmCloseAll'),
      action: () => void handleCloseAllSessions(),
    }
  }, [confirm, t, handleCloseAllSessions])

  const formatDate = (value: string | null): string => {
    if (!value) return '—'
    return new Intl.DateTimeFormat(i18n.language, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(value))
  }

  if (panel === 'backup') {
    return (
      <main className="min-h-dvh bg-map-primary px-4 py-6 text-map-text sm:px-6">
        <div className="mx-auto w-full max-w-3xl">
          <Link
            to="/settings/security"
            className="inline-block text-base font-semibold text-mercedes-accent underline decoration-mercedes-accent/40 underline-offset-4"
            onClick={(event) => {
              event.preventDefault()
              setPanel('idle')
              void loadRecoveryStatus()
            }}
          >
            {t('settings:securityTitle')}
          </Link>

          <BackupCodesPanel
            codes={backupCodes}
            copied={copied}
            onCopy={() => void handleCopyCodes()}
            onDownload={handleDownloadCodes}
            onDone={() => {
              setPanel('idle')
              void loadRecoveryStatus()
            }}
          />
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-dvh bg-map-primary px-4 py-6 text-map-text sm:px-6">
      <div className="mx-auto w-full max-w-3xl">
        <Link
          to="/map"
          className="inline-block text-base text-map-muted underline decoration-map-muted/40 underline-offset-4 transition-colors hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {t('auth:backToMap')}
        </Link>

        <header className="mt-4">
          <p className="text-base font-semibold uppercase tracking-[0.18em] text-mercedes-accent">
            Nortia
          </p>
          <h1 className="mt-2 text-title font-semibold leading-tight sm:text-headline">
            {t('settings:securityTitle')}
          </h1>
          <p className="mt-2 text-body leading-relaxed text-map-muted">
            {t('settings:securitySubtitle')}
          </p>
        </header>

        <SettingsNav />

        <div className="mt-6 grid gap-5">
          {twoFactorMethod === 'none' ? (
            <p className="rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 text-base leading-snug text-warning">
              {t('settings:securityRecommendation')}
            </p>
          ) : null}

          {error ? <FormAlert message={t(error)} /> : null}
          {notice ? (
            <p
              role="status"
              className="rounded-xl border border-success/40 bg-success/10 px-4 py-3 text-base leading-snug text-success"
            >
              {t(notice)}
            </p>
          ) : null}

          <Section title={t('settings:twoFactor')} description={t('settings:twoFactorBody')}>
            <div className="grid gap-4 sm:grid-cols-2">
              <article className="rounded-xl border border-map-border bg-map-primary p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h3 className="text-body font-semibold text-map-text">
                    {t('settings:twoFactorEmail')}
                  </h3>
                  <StatusBadge
                    active={twoFactorMethod === 'email'}
                    label={
                      twoFactorMethod === 'email'
                        ? t('settings:active')
                        : t('settings:twoFactorOff')
                    }
                  />
                </div>
                <p className="mt-2 text-base leading-relaxed text-map-muted">
                  {t('settings:twoFactorEmailBody')}
                </p>
                <div className="mt-4">
                  {twoFactorMethod === 'email' ? (
                    <button
                      type="button"
                      className={dangerButtonClass}
                      onClick={() => setConfirm('disable-email')}
                      disabled={busy}
                    >
                      {t('settings:deactivate')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={secondaryButtonClass}
                      onClick={requestEmailSetup}
                      disabled={busy}
                    >
                      {twoFactorMethod === 'totp'
                        ? t('settings:switchToEmail')
                        : t('settings:activate')}
                    </button>
                  )}
                </div>
              </article>

              <article className="rounded-xl border border-map-border bg-map-primary p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h3 className="text-body font-semibold text-map-text">
                    {t('settings:twoFactorTotp')}
                  </h3>
                  <StatusBadge
                    active={twoFactorMethod === 'totp'}
                    label={
                      twoFactorMethod === 'totp'
                        ? t('settings:active')
                        : t('settings:twoFactorOff')
                    }
                  />
                </div>
                <p className="mt-2 text-base leading-relaxed text-map-muted">
                  {t('settings:twoFactorTotpBody')}
                </p>
                <div className="mt-4">
                  {twoFactorMethod === 'totp' ? (
                    <button
                      type="button"
                      className={dangerButtonClass}
                      onClick={() => setConfirm('disable-totp')}
                      disabled={busy}
                    >
                      {t('settings:deactivate')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={secondaryButtonClass}
                      onClick={() => void handleStartTotp()}
                      disabled={busy}
                    >
                      {t('settings:activate')}
                    </button>
                  )}
                </div>
              </article>
            </div>

            {panel === 'email' ? (
              <form
                onSubmit={handleVerifyEmail}
                className="mt-5 grid gap-4 rounded-xl border border-mercedes-blue-gray/50 bg-map-primary p-4"
              >
                <h3 className="text-body font-semibold">{t('settings:emailSetupTitle')}</h3>
                <p className="text-base leading-relaxed text-map-muted">
                  {t('settings:emailSetupBody', { email })}
                </p>
                <FormField
                  id="security-email-code"
                  label={t('auth:codeLabel')}
                  value={emailCode}
                  onChange={setEmailCode}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder={t('auth:codePlaceholder')}
                  disabled={busy}
                />
                <div className="flex flex-wrap items-center gap-3">
                  <button type="submit" className={primaryButtonClass} disabled={busy}>
                    {busy ? t('settings:activating') : t('settings:activateProtection')}
                  </button>
                  <button
                    type="button"
                    className={secondaryButtonClass}
                    onClick={() => void handleEnableEmail()}
                    disabled={busy}
                  >
                    {t('auth:resendCode')}
                  </button>
                  <button
                    type="button"
                    className={textButtonClass}
                    onClick={() => {
                      setPanel('idle')
                      resetMessages()
                    }}
                    disabled={busy}
                  >
                    {t('common:cancel')}
                  </button>
                </div>
                <MailhogLink />
              </form>
            ) : null}

            {panel === 'totp' && enrollment ? (
              <form
                onSubmit={handleVerifyTotp}
                className="mt-5 grid gap-4 rounded-xl border border-mercedes-blue-gray/50 bg-map-primary p-4"
              >
                <h3 className="text-body font-semibold">{t('settings:totpSetupTitle')}</h3>
                <p className="text-base leading-relaxed text-map-muted">
                  {t('settings:totpSetupBody')}
                </p>
                <img
                  src={enrollment.qrCode}
                  alt={t('settings:totpSetupTitle')}
                  className="mx-auto size-48 rounded-lg bg-white p-2"
                />
                <p className="break-all text-base leading-relaxed text-map-muted">
                  {t('settings:totpSecret')}{' '}
                  <code className="font-mono text-map-text">{enrollment.secret}</code>
                </p>
                <FormField
                  id="security-totp-code"
                  label={t('settings:totpCodeLabel')}
                  value={totpCode}
                  onChange={setTotpCode}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder={t('auth:codePlaceholder')}
                  disabled={busy}
                />
                <div className="flex flex-wrap items-center gap-3">
                  <button type="submit" className={primaryButtonClass} disabled={busy}>
                    {busy ? t('settings:activating') : t('settings:activateProtection')}
                  </button>
                  <button
                    type="button"
                    className={secondaryButtonClass}
                    onClick={() => void cancelTotpSetup()}
                    disabled={busy}
                  >
                    {t('common:cancel')}
                  </button>
                </div>
              </form>
            ) : null}
          </Section>

          <Section
            title={t('settings:backupCodes')}
            description={t('settings:backupCodesBody')}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="text-body text-map-muted">
                {recoveryStatus
                  ? t('settings:backupCodesRemaining', {
                      remaining: recoveryStatus.remaining,
                      total: recoveryStatus.total,
                    })
                  : t('settings:backupCodesMissing')}
              </p>

              {twoFactorMethod === 'totp' ? (
                <button
                  type="button"
                  className={secondaryButtonClass}
                  onClick={() => void handleGenerateCodes(Boolean(recoveryStatus))}
                  disabled={busy}
                >
                  {recoveryStatus
                    ? t('settings:regenerateBackupCodes')
                    : t('settings:generateBackupCodes')}
                </button>
              ) : (
                <p className="text-base text-map-muted">
                  {t('settings:backupCodesNeedTotp')}
                </p>
              )}
            </div>
          </Section>

          <Section title={t('settings:sessionsTitle')} description={t('settings:sessionsBody')}>
            {sessionsLoading ? (
              <p className="text-body text-map-muted">{t('common:loading')}</p>
            ) : sessions.length === 0 ? (
              <p className="text-body text-map-muted">{t('settings:sessionsEmpty')}</p>
            ) : (
              <ul className="grid gap-3">
                {sessions.map((session) => (
                  <li
                    key={session.id}
                    className="rounded-xl border border-map-border bg-map-primary p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-body font-semibold text-map-text">
                          {session.is_current
                            ? t('settings:currentSession')
                            : describeDevice(session.user_agent, t)}
                        </p>
                        <p className="mt-1 text-base text-map-muted">
                          {t('settings:lastActivity')}: {formatDate(session.updated_at ?? session.created_at)}
                        </p>
                      </div>
                      {session.is_current ? (
                        <StatusBadge active label={t('settings:currentBadge')} />
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <button
              type="button"
              className={`${dangerButtonClass} mt-5 w-full`}
              onClick={() => setConfirm('close-sessions')}
              disabled={busy || sessions.length === 0}
            >
              {busy && confirm === 'close-sessions'
                ? t('settings:closingSessions')
                : t('settings:closeAllSessions')}
            </button>
          </Section>
        </div>
      </div>

      {confirm === 'disable-totp' || confirm === 'switch-email' ? (
        <TotpConfirmDialog
          title={t('settings:confirmTotpTitle')}
          body={t('settings:confirmTotpBody')}
          confirmLabel={t('settings:confirmTotpAction')}
          onConfirm={(code) =>
            handleTotpRemoval(
              code,
              confirm === 'switch-email' ? 'switch-email' : 'disable-totp',
            )
          }
          onCancel={() => setConfirm(null)}
        />
      ) : confirm ? (
        <ConfirmDialog
          title={confirmContent.title}
          body={confirmContent.body}
          confirmLabel={confirmContent.label}
          busy={busy}
          onConfirm={confirmContent.action}
          onCancel={() => setConfirm(null)}
        />
      ) : null}
    </main>
  )
}
