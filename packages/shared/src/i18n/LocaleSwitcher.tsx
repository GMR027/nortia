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
    <label className={`inline-flex items-center ${className}`}>
      <span className="sr-only">{t('language')}</span>
      <select
        value={locale}
        onChange={(event) => void changeLocale(event.target.value as Locale)}
        className="min-h-11 rounded-lg border border-map-border bg-map-elevated px-3 text-base font-medium text-map-text shadow-sm outline-none transition-colors hover:border-mercedes-blue-gray focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <option value="es">{t('spanish')}</option>
        <option value="en">{t('english')}</option>
      </select>
    </label>
  )
}
