import type { VoiceLocale, VoiceOption } from './voiceSettings'

export type TTSProviderKind = 'piper' | 'browser' | 'native'

export type TTSVoice = VoiceOption & {
  downloaded: boolean
}

export type TTSProgress = {
  loaded: number
  total: number
}

export type TTSSpeakOptions = {
  voiceId: string
  languageTag: string
  volume?: number
  rate?: number
  signal?: AbortSignal
}

export type TTSProvider = {
  readonly kind: TTSProviderKind
  readonly supported: boolean
  speak(text: string, options: TTSSpeakOptions): Promise<void>
  stop(): void
  listVoices(): Promise<TTSVoice[]>
  prepareVoice?(
    modelId: string,
    onProgress?: (progress: TTSProgress) => void,
  ): Promise<void>
  removeVoice?(modelId: string): Promise<void>
}

export type { VoiceLocale }
