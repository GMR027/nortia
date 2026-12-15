import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { BrandLogo } from '../../components/BrandLogo'

type AuthLayoutProps = {
  title: string
  subtitle?: string
  children: ReactNode
  footer?: ReactNode
}

export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  const { t } = useTranslation()

  return (
    <main className="grid min-h-dvh place-items-center bg-map-primary px-5 py-10 text-map-text">
      <section className="w-full max-w-md rounded-2xl border border-map-border bg-map-elevated p-6 shadow-panel sm:p-8">
        <Link
          to="/map"
          aria-label={t('appName')}
          className="inline-flex rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus"
        >
          <BrandLogo size={40} />
        </Link>

        <h1 className="mt-5 text-title font-semibold leading-tight sm:text-headline">{title}</h1>
        {subtitle ? <p className="mt-2 text-body leading-relaxed text-map-muted">{subtitle}</p> : null}

        <div className="mt-6">{children}</div>

        {footer ? (
          <div className="mt-6 border-t border-map-border/70 pt-4 text-body text-map-muted">
            {footer}
          </div>
        ) : null}

        <Link
          to="/map"
          className="mt-6 inline-block text-body text-map-muted underline decoration-map-muted/40 underline-offset-4 transition-colors hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {t('auth:backToMap')}
        </Link>
      </section>
    </main>
  )
}
