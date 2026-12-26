import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import 'maplibre-gl/dist/maplibre-gl.css'
import './index.css'
import App from './App'
import { ErrorBoundary, ErrorScreen } from '@nortia/shared/errors'
import { errorReporter } from './lib/errorReporter'
import i18n from './i18n'
import { registerOfflineProtocol } from './features/offline/protocol'
import { registerTerrainProtocol } from './features/map/terrainTiles'
import { registerOfflineServiceWorker } from './features/offline/serviceWorker'
import { initInstallPrompt } from './features/pwa/useInstallPrompt'

if (/NortiaAndroid\//.test(navigator.userAgent)) {
  document.documentElement.dataset.nativeShell = 'true'
}

errorReporter.install()
registerOfflineProtocol()
registerTerrainProtocol()
registerOfflineServiceWorker()
initInstallPrompt()

const rootElement = document.getElementById('root')!
const simulationRequested =
  import.meta.env.DEV &&
  new URLSearchParams(window.location.search).get('simulation') === '1'

if (simulationRequested) {
  void import('./features/navigation/navigationSimulation').then(
    ({ startNavigationSimulation }) => startNavigationSimulation(rootElement),
  )
} else {
  createRoot(rootElement).render(
    <StrictMode>
      <ErrorBoundary
        onError={errorReporter.capture}
        fallback={(retry) => (
          <ErrorScreen
            onRetry={retry}
            homeHref="/map"
            homeLabel={i18n.t('errors:crashHomeMap')}
          />
        )}
      >
        <App />
      </ErrorBoundary>
    </StrictMode>,
  )
}
