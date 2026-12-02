import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { getInitialLocale, NAMESPACES, resources } from '@nortia/shared/i18n'

const initialLocale = getInitialLocale()

void i18n.use(initReactI18next).init({
  resources,
  lng: initialLocale,
  fallbackLng: 'es',
  supportedLngs: ['es', 'en'],
  defaultNS: 'common',
  ns: [...NAMESPACES],
  interpolation: {
    escapeValue: false,
  },
  returnNull: false,
})

if (typeof document !== 'undefined') {
  document.documentElement.lang = initialLocale
}

export default i18n
