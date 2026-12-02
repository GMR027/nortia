import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { LocaleGate } from '@nortia/shared/i18n'
import '@fontsource-variable/inter'
import 'maplibre-gl/dist/maplibre-gl.css'
import './i18n'
import './index.css'
import App from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LocaleGate>
      <App />
    </LocaleGate>
  </StrictMode>,
)
