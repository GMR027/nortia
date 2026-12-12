import { BrowserSpeechProvider } from './BrowserSpeechProvider'
import { isPiperSupported, PiperProvider } from './PiperProvider'
import type { TTSProvider } from './TTSProvider'

let cached: TTSProvider | null = null

/**
 * Un solo proveedor para toda la app. En el futuro Tauri podrá devolver
 * aquí un NativePiperProvider con la misma interfaz.
 */
export function getTTSProvider(): TTSProvider {
  if (cached) return cached

  cached = isPiperSupported()
    ? new PiperProvider()
    : new BrowserSpeechProvider()

  return cached
}
