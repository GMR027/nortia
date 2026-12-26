import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { LocaleGate } from '@nortia/shared/i18n'
import '@fontsource-variable/inter'
import { ErrorBoundary, ErrorScreen } from '@nortia/shared/errors'
import i18n from './i18n'
import './index.css'
import App from './App'
import { errorReporter } from './lib/errorReporter'

errorReporter.install()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary
      onError={errorReporter.capture}
      fallback={(retry) => (
        <ErrorScreen
          onRetry={retry}
          homeHref="/overview"
          homeLabel={i18n.t('errors:crashHomePanel')}
        />
      )}
    >
      <LocaleGate>
        <App />
      </LocaleGate>
    </ErrorBoundary>
  </StrictMode>,
)
