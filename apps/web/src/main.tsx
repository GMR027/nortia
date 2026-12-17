import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import 'maplibre-gl/dist/maplibre-gl.css'
import './i18n'
import './index.css'
import App from './App'
import { registerOfflineProtocol } from './features/offline/protocol'
import { registerTerrainProtocol } from './features/map/terrainTiles'
import { registerOfflineServiceWorker } from './features/offline/serviceWorker'
import { initInstallPrompt } from './features/pwa/useInstallPrompt'

if (/NortiaAndroid\//.test(navigator.userAgent)) {
  document.documentElement.dataset.nativeShell = 'true'
}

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
      <App />
    </StrictMode>,
  )
}
