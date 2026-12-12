import type {
  TTSProvider,
  TTSSpeakOptions,
  TTSProgress,
  TTSVoice,
} from './TTSProvider'
import { VOICE_OPTIONS } from './voiceSettings'

function clamp(value: number | undefined, min: number, max: number, fallback: number) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, value))
}

/**
 * Respaldo cuando Piper no está disponible o la voz todavía no se descargó.
 * Usa la voz del sistema; nunca sale audio a Internet.
 */
export class BrowserSpeechProvider implements TTSProvider {
  readonly kind = 'browser' as const
  readonly supported: boolean

  private utterance: SpeechSynthesisUtterance | null = null

  constructor() {
    this.supported =
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      'SpeechSynthesisUtterance' in window
  }

  speak(text: string, options: TTSSpeakOptions): Promise<void> {
    if (!this.supported) {
      return Promise.reject(new Error('voiceUnsupported'))
    }

    window.speechSynthesis.cancel()

    return new Promise((resolve, reject) => {
      const utterance = new SpeechSynthesisUtterance(text)
      const volume = clamp(options.volume, 0, 1, 0.9)
      const rate = clamp(options.rate, 0.7, 1.3, 1)
      const normalized = options.languageTag.toLowerCase()

      utterance.lang = options.languageTag
      utterance.volume = volume
      utterance.rate = rate

      const voice = window.speechSynthesis
        .getVoices()
        .find((item) => item.lang.toLowerCase() === normalized)

      if (voice) utterance.voice = voice

      utterance.onend = () => {
        if (this.utterance === utterance) this.utterance = null
        resolve()
      }
      utterance.onerror = () => {
        if (this.utterance === utterance) this.utterance = null
        reject(new Error('voiceFailed'))
      }

      this.utterance = utterance
      window.speechSynthesis.speak(utterance)
    })
  }

  stop(): void {
    if (!this.supported) return
    window.speechSynthesis.cancel()
    this.utterance = null
  }

  async listVoices(): Promise<TTSVoice[]> {
    return VOICE_OPTIONS.map((option) => ({ ...option, downloaded: true }))
  }

  async prepareVoice(
    _modelId: string,
    _onProgress?: (progress: TTSProgress) => void,
  ): Promise<void> {
    // La voz del navegador ya está disponible.
  }

  async removeVoice(_modelId: string): Promise<void> {
    // No hay archivos que borrar.
  }
}
