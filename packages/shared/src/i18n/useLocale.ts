import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { normalizeLocale, setStoredLocale, type Locale } from './config'

/**
 * Lee y cambia el idioma actual. El cambio se refleja al instante y se recuerda
 * para la próxima visita.
 */
export function useLocale() {
  const { i18n } = useTranslation()
  const locale = normalizeLocale(i18n.resolvedLanguage ?? i18n.language)

  const changeLocale = useCallback(
    async (next: Locale) => {
      await i18n.changeLanguage(next)
      setStoredLocale(next)
      if (typeof document !== 'undefined') {
        document.documentElement.lang = next
      }
    },
    [i18n],
  )

  return { locale, changeLocale }
}
