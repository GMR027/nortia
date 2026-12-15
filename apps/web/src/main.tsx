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

registerOfflineProtocol()
registerTerrainProtocol()
registerOfflineServiceWorker()
initInstallPrompt()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
