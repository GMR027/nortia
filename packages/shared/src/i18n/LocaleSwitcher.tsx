import { useTranslation } from 'react-i18next'
import type { Locale } from './config'
import { useLocale } from './useLocale'

export type LocaleSwitcherProps = {
  className?: string
}

/**
 * Selector de idioma con nombre completo. Nunca usa solo banderas ni iconos.
 */
export function LocaleSwitcher({ className = '' }: LocaleSwitcherProps) {
  const { t } = useTranslation('common')
  const { locale, changeLocale } = useLocale()

  return (
    <label
      className={`relative inline-flex min-h-11 items-center rounded-xl text-map-muted transition-colors hover:bg-map-surface hover:text-map-text focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus ${className}`}
    >
      <span className="sr-only">{t('language')}</span>
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="pointer-events-none ml-2 hidden size-[18px] shrink-0 sm:block"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z" />
      </svg>
      <select
        value={locale}
        onChange={(event) => void changeLocale(event.target.value as Locale)}
        className="min-h-11 cursor-pointer appearance-none bg-transparent py-0 pl-2 pr-6 text-[13px] font-medium text-current outline-none sm:pl-1.5 sm:pr-7"
      >
        <option value="es" className="bg-map-elevated text-map-text">
          {t('spanish')}
        </option>
        <option value="en" className="bg-map-elevated text-map-text">
          {t('english')}
        </option>
      </select>
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="pointer-events-none absolute right-1.5 size-4"
      >
        <path d="m6 9 6 6 6-6" />
      </svg>
    </label>
  )
}
