import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  CheckCircle2,
  Download,
  MonitorDown,
  Share,
  Smartphone,
} from 'lucide-react'
import { useEnvironment } from './useEnvironment'
import { useInstallPrompt } from './useInstallPrompt'

const primaryButtonClass =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

export function InstallPromptCard() {
  const { t } = useTranslation('settings')
  const environment = useEnvironment()
  const { canInstall, installed, promptInstall } = useInstallPrompt()
  const [message, setMessage] = useState<string | null>(null)

  const isInstalled = installed || environment.isPWA

  if (isInstalled) {
    return (
      <div
        data-testid="install-card"
        data-install-state="installed"
        className="flex items-start gap-3 rounded-xl border border-success/40 bg-success/10 p-4"
      >
        <CheckCircle2
          aria-hidden="true"
          size={22}
          className="mt-0.5 shrink-0 text-success"
        />
        <div>
          <p className="text-body font-semibold text-map-text">
            {t('aboutInstallInstalledTitle')}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-map-muted">
            {t('aboutInstallInstalledBody')}
          </p>
        </div>
      </div>
    )
  }

  if (canInstall) {
    return (
      <div
        data-testid="install-card"
        data-install-state="available"
        className="grid gap-4 rounded-xl border border-mercedes-accent/40 bg-map-primary p-4 sm:grid-cols-[auto_1fr]"
      >
        <img
          src="/icons/icon-192.png"
          alt=""
          width={64}
          height={64}
          className="size-16 rounded-[22%] border border-map-border shadow-sm"
        />
        <div>
          <p className="text-body font-semibold text-map-text">
            {t('aboutInstallAvailableTitle')}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-map-muted">
            {environment.isMobile
              ? t('aboutInstallAvailableMobile')
              : t('aboutInstallAvailableDesktop')}
          </p>
          <button
            type="button"
            className={`${primaryButtonClass} mt-4`}
            onClick={() => {
              setMessage(null)
              void promptInstall().then((outcome) => {
                if (outcome === 'dismissed') {
                  setMessage(t('aboutInstallDismissed'))
                }
              })
            }}
          >
            <Download aria-hidden="true" size={18} />
            {t('aboutInstallButton')}
          </button>
          {message ? (
            <p className="mt-3 text-sm text-map-muted">{message}</p>
          ) : null}
        </div>
      </div>
    )
  }

  if (environment.isIOS) {
    return (
      <div
        data-testid="install-card"
        data-install-state="ios"
        className="rounded-xl border border-map-border bg-map-primary p-4"
      >
        <p className="flex items-center gap-2 text-body font-semibold">
          <Smartphone
            aria-hidden="true"
            size={20}
            className="text-mercedes-accent"
          />
          {t('aboutInstallIosTitle')}
        </p>
        <ol className="mt-3 grid gap-2 text-sm leading-relaxed text-map-muted">
          <li className="flex items-start gap-2">
            <span className="mt-0.5 font-semibold text-map-text">1.</span>
            <Share aria-hidden="true" size={16} className="mt-0.5 shrink-0" />
            {t('aboutInstallIosStep1')}
          </li>
          <li className="flex items-start gap-2">
            <span className="mt-0.5 font-semibold text-map-text">2.</span>
            {t('aboutInstallIosStep2')}
          </li>
          <li className="flex items-start gap-2">
            <span className="mt-0.5 font-semibold text-map-text">3.</span>
            {t('aboutInstallIosStep3')}
          </li>
        </ol>
      </div>
    )
  }

  return (
    <div
      data-testid="install-card"
      data-install-state="hint"
      className="flex items-start gap-3 rounded-xl border border-map-border bg-map-primary p-4"
    >
      <MonitorDown
        aria-hidden="true"
        size={22}
        className="mt-0.5 shrink-0 text-mercedes-accent"
      />
      <div>
        <p className="text-body font-semibold text-map-text">
          {environment.isMobile
            ? t('aboutInstallHintMobileTitle')
            : t('aboutInstallHintDesktopTitle')}
        </p>
        <p className="mt-1 text-sm leading-relaxed text-map-muted">
          {environment.isMobile
            ? t('aboutInstallHintMobileBody')
            : t('aboutInstallHintDesktopBody')}
        </p>
      </div>
    </div>
  )
}
