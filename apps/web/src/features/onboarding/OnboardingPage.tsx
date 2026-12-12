import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useLocale, type Locale } from '@nortia/shared/i18n'
import { useAuth } from '../auth/AuthContext'
import { AuthSubmitButton } from '../auth/AuthSubmitButton'
import { FullPageLoading } from '../../components/FullPageLoading'
import { useUserPreferences } from '../settings/UserPreferencesContext'
import { supabase } from '../../lib/supabase'

type Step = 'welcome' | 'language' | 'location' | 'performance' | 'finish'
type PerformanceMode = 'auto' | 'fast' | 'detailed'
type LocationStatus = 'idle' | 'granted' | 'denied' | 'unavailable'

const STEP_NUMBER: Record<Step, number> = {
  welcome: 1,
  language: 2,
  location: 3,
  performance: 4,
  finish: 5,
}

const TOTAL_STEPS = 5

const secondaryButtonClass =
  'min-h-12 w-full rounded-lg border border-map-border bg-map-primary px-5 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

function OnboardingLayout({
  step,
  title,
  children,
  actions,
}: {
  step: Step
  title: string
  children: ReactNode
  actions: ReactNode
}) {
  const { t } = useTranslation('common')
  const current = STEP_NUMBER[step]
  const progressLabel = t('onboarding.step', { current, total: TOTAL_STEPS })

  return (
    <main className="grid min-h-dvh place-items-center bg-map-primary px-5 py-10 text-map-text">
      <section className="w-full max-w-lg rounded-2xl border border-map-border bg-map-elevated p-6 shadow-panel sm:p-8">
        <div className="flex items-center justify-between gap-3">
          <p className="text-base font-semibold uppercase tracking-[0.18em] text-mercedes-accent">
            Nortia
          </p>
          <p className="text-base text-map-muted">{progressLabel}</p>
        </div>

        <div
          className="mt-3 h-2 overflow-hidden rounded-full bg-map-primary-strong"
          role="progressbar"
          aria-label={progressLabel}
          aria-valuemin={1}
          aria-valuemax={TOTAL_STEPS}
          aria-valuenow={current}
        >
          <div
            className="h-full rounded-full bg-mercedes-accent"
            style={{ width: `${(current / TOTAL_STEPS) * 100}%` }}
          />
        </div>

        <h1 className="mt-6 text-title font-semibold leading-tight sm:text-headline">{title}</h1>
        <div className="mt-3">{children}</div>
        <div className="mt-8 grid gap-3">{actions}</div>
      </section>
    </main>
  )
}

export function OnboardingPage() {
  const { t } = useTranslation(['common', 'errors'])
  const { loading, user, profile, refreshProfile } = useAuth()
  const { locale, changeLocale } = useLocale()
  const { updatePreferences, refreshPreferences } = useUserPreferences()
  const navigate = useNavigate()

  const [step, setStep] = useState<Step>('welcome')
  const [selectedLocale, setSelectedLocale] = useState<Locale>(locale)
  const [performance, setPerformance] = useState<PerformanceMode>('auto')
  const [locationStatus, setLocationStatus] = useState<LocationStatus>('idle')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!loading && profile?.onboarded_at) {
      navigate('/map', { replace: true })
    }
  }, [loading, profile?.onboarded_at, navigate])

  const saveSettings = async (values: {
    locale?: Locale
    performance_mode?: PerformanceMode
  }) => {
    if (!user) throw new Error('missing user')

    const { error: settingsError } = await supabase
      .from('user_settings')
      .upsert({ user_id: user.id, ...values }, { onConflict: 'user_id' })

    if (settingsError) throw settingsError
  }

  const goBack = () => {
    setError(null)
    if (step === 'language') setStep('welcome')
    if (step === 'location') setStep('language')
    if (step === 'performance') setStep('location')
    if (step === 'finish') setStep('performance')
  }

  const chooseLanguage = (nextLocale: Locale) => {
    setSelectedLocale(nextLocale)
    void changeLocale(nextLocale)
  }

  const continueLanguage = async () => {
    setError(null)
    setSaving(true)

    try {
      await saveSettings({ locale: selectedLocale })
      setStep('location')
    } catch {
      setError('onboarding.saveError')
    } finally {
      setSaving(false)
    }
  }

  const continuePerformance = async () => {
    setError(null)
    setSaving(true)

    try {
      await saveSettings({ performance_mode: performance })
      await refreshPreferences()
      setStep('finish')
    } catch {
      setError('onboarding.saveError')
    } finally {
      setSaving(false)
    }
  }

  const requestLocation = () => {
    setError(null)

    if (!navigator.geolocation) {
      setLocationStatus('unavailable')
      return
    }

    navigator.geolocation.getCurrentPosition(
      () => {
        setLocationStatus('granted')
        void updatePreferences({ locationConsent: true })
      },
      (geoError) => {
        const denied = geoError.code === geoError.PERMISSION_DENIED
        setLocationStatus(denied ? 'denied' : 'unavailable')
        if (denied) void updatePreferences({ locationConsent: false })
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    )
  }

  const skipLocation = () => {
    void updatePreferences({ locationConsent: false })
    setStep('performance')
  }

  const finishOnboarding = async () => {
    if (!user) return
    setError(null)
    setSaving(true)

    try {
      const { error: profileError } = await supabase
        .from('profiles')
        .update({ onboarded_at: new Date().toISOString() })
        .eq('id', user.id)

      if (profileError) throw profileError
      await refreshProfile()
      navigate('/map', { replace: true })
    } catch {
      setError('onboarding.saveError')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <FullPageLoading />

  const errorNotice = error ? (
    <p
      role="alert"
      className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-base leading-snug text-danger"
    >
      {t(error)}
    </p>
  ) : null

  if (step === 'welcome') {
    return (
      <OnboardingLayout
        step={step}
        title={t('onboarding.welcomeTitle')}
        actions={
          <AuthSubmitButton type="button" onClick={() => setStep('language')}>
            {t('onboarding.welcomeCta')}
          </AuthSubmitButton>
        }
      >
        <p className="text-body leading-relaxed text-map-muted">{t('onboarding.welcomeBody')}</p>
      </OnboardingLayout>
    )
  }

  if (step === 'language') {
    return (
      <OnboardingLayout
        step={step}
        title={t('onboarding.languageTitle')}
        actions={
          <>
            {errorNotice}
            <AuthSubmitButton type="button" loading={saving} onClick={() => void continueLanguage()}>
              {saving ? t('onboarding.saving') : t('onboarding.continue')}
            </AuthSubmitButton>
            <button type="button" className={secondaryButtonClass} onClick={goBack}>
              {t('onboarding.back')}
            </button>
          </>
        }
      >
        <p className="text-body leading-relaxed text-map-muted">{t('onboarding.languageBody')}</p>

        <div className="mt-5 grid gap-3" role="group" aria-label={t('onboarding.languageTitle')}>
          {(['es', 'en'] as const).map((code) => {
            const selected = selectedLocale === code
            return (
              <button
                key={code}
                type="button"
                aria-pressed={selected}
                onClick={() => chooseLanguage(code)}
                className={`flex min-h-14 items-center justify-between rounded-lg border px-4 text-left text-body font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                  selected
                    ? 'border-mercedes-accent bg-map-primary-strong text-map-text'
                    : 'border-map-border bg-map-primary text-map-muted hover:border-mercedes-blue-gray'
                }`}
              >
                <span>{code === 'es' ? t('spanish') : t('english')}</span>
                {selected ? <span aria-hidden="true">✓</span> : null}
              </button>
            )
          })}
        </div>
      </OnboardingLayout>
    )
  }

  if (step === 'location') {
    const showContinue = locationStatus !== 'idle'

    return (
      <OnboardingLayout
        step={step}
        title={t('onboarding.locationTitle')}
        actions={
          <>
            {errorNotice}
            {locationStatus === 'granted' ? (
              <p role="status" className="text-base leading-snug text-success">
                {t('onboarding.locationGranted')}
              </p>
            ) : null}
            {locationStatus === 'denied' ? (
              <p role="status" className="text-base leading-snug text-map-muted">
                {t('onboarding.locationDenied')}
              </p>
            ) : null}
            {locationStatus === 'unavailable' ? (
              <p role="status" className="text-base leading-snug text-map-muted">
                {t('onboarding.locationUnavailable')}
              </p>
            ) : null}

            {showContinue ? (
              <AuthSubmitButton type="button" onClick={() => setStep('performance')}>
                {t('onboarding.continue')}
              </AuthSubmitButton>
            ) : (
              <>
                <AuthSubmitButton type="button" onClick={requestLocation}>
                  {t('onboarding.allowLocation')}
                </AuthSubmitButton>
                <button
                  type="button"
                  className={secondaryButtonClass}
                  onClick={skipLocation}
                >
                  {t('onboarding.notNow')}
                </button>
              </>
            )}

            <button type="button" className={secondaryButtonClass} onClick={goBack}>
              {t('onboarding.back')}
            </button>
          </>
        }
      >
        <p className="text-body leading-relaxed text-map-muted">{t('onboarding.locationBody')}</p>
      </OnboardingLayout>
    )
  }

  if (step === 'performance') {
    const options: Array<{ value: PerformanceMode; title: string; help: string }> = [
      {
        value: 'auto',
        title: t('onboarding.performanceAuto'),
        help: t('onboarding.performanceAutoHelp'),
      },
      {
        value: 'fast',
        title: t('onboarding.performanceFast'),
        help: t('onboarding.performanceFastHelp'),
      },
      {
        value: 'detailed',
        title: t('onboarding.performanceDetail'),
        help: t('onboarding.performanceDetailHelp'),
      },
    ]

    return (
      <OnboardingLayout
        step={step}
        title={t('onboarding.performanceTitle')}
        actions={
          <>
            {errorNotice}
            <AuthSubmitButton
              type="button"
              loading={saving}
              onClick={() => void continuePerformance()}
            >
              {saving ? t('onboarding.saving') : t('onboarding.continue')}
            </AuthSubmitButton>
            <button type="button" className={secondaryButtonClass} onClick={goBack}>
              {t('onboarding.back')}
            </button>
          </>
        }
      >
        <p className="text-body leading-relaxed text-map-muted">{t('onboarding.performanceBody')}</p>

        <div className="mt-5 grid gap-3" role="group" aria-label={t('onboarding.performanceTitle')}>
          {options.map((option) => {
            const selected = performance === option.value
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={selected}
                onClick={() => setPerformance(option.value)}
                className={`rounded-lg border px-4 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                  selected
                    ? 'border-mercedes-accent bg-map-primary-strong'
                    : 'border-map-border bg-map-primary hover:border-mercedes-blue-gray'
                }`}
              >
                <span className="flex items-center justify-between gap-3">
                  <span className="text-body font-semibold text-map-text">{option.title}</span>
                  {selected ? <span aria-hidden="true">✓</span> : null}
                </span>
                <span className="mt-1 block text-base leading-snug text-map-muted">
                  {option.help}
                </span>
              </button>
            )
          })}
        </div>
      </OnboardingLayout>
    )
  }

  return (
    <OnboardingLayout
      step={step}
      title={t('onboarding.finishTitle')}
      actions={
        <>
          {errorNotice}
          <AuthSubmitButton type="button" loading={saving} onClick={() => void finishOnboarding()}>
            {saving ? t('onboarding.saving') : t('onboarding.finishCta')}
          </AuthSubmitButton>
          <button type="button" className={secondaryButtonClass} onClick={goBack}>
            {t('onboarding.back')}
          </button>
        </>
      }
    >
      <div className="flex items-start gap-4">
        <span
          aria-hidden="true"
          className="grid size-12 shrink-0 place-items-center rounded-full bg-mercedes-accent text-title font-bold text-accent-contrast"
        >
          ✓
        </span>
        <p className="text-body leading-relaxed text-map-muted">{t('onboarding.finishBody')}</p>
      </div>
    </OnboardingLayout>
  )
}
