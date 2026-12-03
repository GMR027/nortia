import { useTranslation } from 'react-i18next'

export function MailhogLink({ className = '' }: { className?: string }) {
  const { t } = useTranslation('auth')
  const isLocal =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')

  if (!isLocal) return null

  return (
    <a
      href="http://localhost:8025"
      target="_blank"
      rel="noreferrer noopener"
      className={`inline-block text-base font-medium text-mercedes-accent underline decoration-mercedes-accent/40 underline-offset-4 transition-colors hover:decoration-mercedes-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${className}`}
    >
      {t('openMailhog')}
    </a>
  )
}
