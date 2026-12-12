export const VOICE_LOCALES = ['es_MX', 'es_ES', 'en_US'] as const
export type VoiceLocale = (typeof VOICE_LOCALES)[number]

export type VoiceSettings = {
  locale: VoiceLocale
  volume: number
  rate: number
}

export type VoiceOption = {
  locale: VoiceLocale
  modelId: string
  labelKey: string
  nameKey: string
  languageTag: string
  sizeBytes: number
}

export const DEFAULT_VOICE_SETTINGS: VoiceSettings = {
  locale: 'es_MX',
  volume: 0.9,
  rate: 1,
}

export const MIN_VOICE_VOLUME = 0
export const MAX_VOICE_VOLUME = 1
export const MIN_VOICE_RATE = 0.7
export const MAX_VOICE_RATE = 1.3

export const VOICE_OPTIONS: VoiceOption[] = [
  {
    locale: 'es_MX',
    modelId: 'es_MX-ald-medium',
    labelKey: 'voiceEsMx',
    nameKey: 'voiceEsMxName',
    languageTag: 'es-MX',
    sizeBytes: 63_201_294,
  },
  {
    locale: 'es_ES',
    modelId: 'es_ES-davefx-medium',
    labelKey: 'voiceEsEs',
    nameKey: 'voiceEsEsName',
    languageTag: 'es-ES',
    sizeBytes: 63_201_294,
  },
  {
    locale: 'en_US',
    modelId: 'en_US-hfc_female-medium',
    labelKey: 'voiceEnUs',
    nameKey: 'voiceEnUsName',
    languageTag: 'en-US',
    sizeBytes: 63_201_294,
  },
]

function includes<T extends string>(
  values: readonly T[],
  value: unknown,
): value is T {
  return typeof value === 'string' && values.includes(value as T)
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value * 100) / 100))
}

export function parseVoiceSettings(value: unknown): VoiceSettings {
  const source =
    value && typeof value === 'object'
      ? (value as Partial<Record<keyof VoiceSettings, unknown>>)
      : {}

  return {
    locale: includes(VOICE_LOCALES, source.locale)
      ? source.locale
      : DEFAULT_VOICE_SETTINGS.locale,
    volume:
      typeof source.volume === 'number' && Number.isFinite(source.volume)
        ? clamp(source.volume, MIN_VOICE_VOLUME, MAX_VOICE_VOLUME)
        : DEFAULT_VOICE_SETTINGS.volume,
    rate:
      typeof source.rate === 'number' && Number.isFinite(source.rate)
        ? clamp(source.rate, MIN_VOICE_RATE, MAX_VOICE_RATE)
        : DEFAULT_VOICE_SETTINGS.rate,
  }
}

export function voiceOption(locale: VoiceLocale): VoiceOption {
  return (
    VOICE_OPTIONS.find((option) => option.locale === locale) ?? VOICE_OPTIONS[0]
  )
}

export function voiceForSession(
  settings: VoiceSettings,
  language: 'es' | 'en',
): VoiceOption {
  if (language === 'en') return voiceOption('en_US')
  if (settings.locale === 'en_US') return voiceOption('es_MX')
  return voiceOption(settings.locale)
}

export function voiceLanguageTag(option: VoiceOption): string {
  return option.languageTag
}

export function formatVoiceSize(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
