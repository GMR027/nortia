import { describe, expect, it } from 'vitest'
import {
  shouldAnnounceStage,
  voicePrefix,
} from './announcement'
import {
  DEFAULT_VOICE_SETTINGS,
  MAX_VOICE_RATE,
  MAX_VOICE_VOLUME,
  MIN_VOICE_RATE,
  MIN_VOICE_VOLUME,
  VOICE_OPTIONS,
  formatVoiceSize,
  parseVoiceSettings,
  voiceForSession,
  voiceOption,
} from './voiceSettings'

describe('voz de navegación', () => {
  it('limpia y limita los ajustes de voz', () => {
    expect(parseVoiceSettings(null)).toEqual(DEFAULT_VOICE_SETTINGS)
    expect(
      parseVoiceSettings({
        locale: 'fr_FR',
        volume: 2,
        rate: 0.1,
      }),
    ).toEqual({
      locale: 'es_MX',
      volume: MAX_VOICE_VOLUME,
      rate: MIN_VOICE_RATE,
    })
    expect(
      parseVoiceSettings({
        locale: 'es_ES',
        volume: -1,
        rate: 2,
      }),
    ).toEqual({
      locale: 'es_ES',
      volume: MIN_VOICE_VOLUME,
      rate: MAX_VOICE_RATE,
    })
  })

  it('elige la voz según el idioma de la ruta', () => {
    expect(voiceForSession({ ...DEFAULT_VOICE_SETTINGS, locale: 'es_ES' }, 'es')).toMatchObject({
      locale: 'es_ES',
      modelId: 'es_ES-davefx-medium',
    })
    expect(voiceForSession({ ...DEFAULT_VOICE_SETTINGS, locale: 'es_ES' }, 'en')).toMatchObject({
      locale: 'en_US',
      modelId: 'en_US-hfc_female-medium',
    })
    expect(voiceForSession({ ...DEFAULT_VOICE_SETTINGS, locale: 'en_US' }, 'es')).toMatchObject({
      locale: 'es_MX',
    })
  })

  it('anuncia 1 km, 300 m y ahora una sola vez por etapa', () => {
    expect(shouldAnnounceStage(1_000, 'far')).toBe(true)
    expect(shouldAnnounceStage(501, 'far')).toBe(true)
    expect(shouldAnnounceStage(500, 'far')).toBe(false)
    expect(shouldAnnounceStage(300, 'approach')).toBe(true)
    expect(shouldAnnounceStage(31, 'approach')).toBe(true)
    expect(shouldAnnounceStage(30, 'approach')).toBe(false)
    expect(shouldAnnounceStage(30, 'now')).toBe(true)
    expect(shouldAnnounceStage(0, 'now')).toBe(true)
    expect(shouldAnnounceStage(-1, 'now')).toBe(false)
  })

  it('redondea los prefijos naturales', () => {
    expect(voicePrefix(20)).toEqual({ key: 'voiceNow' })
    expect(voicePrefix(347)).toEqual({
      key: 'voiceInMeters',
      options: { distance: 350 },
    })
    expect(voicePrefix(1_000)).toEqual({ key: 'voiceInKilometer' })
    expect(voicePrefix(1_500)).toEqual({
      key: 'voiceInKilometers',
      options: { distance: 1.5 },
    })
  })

  it('conoce las tres voces y sus tamaños', () => {
    expect(VOICE_OPTIONS.map((voice) => voice.locale)).toEqual([
      'es_MX',
      'es_ES',
      'en_US',
    ])
    expect(voiceOption('en_US').languageTag).toBe('en-US')
    expect(formatVoiceSize(63_201_294)).toBe('60.3 MB')
  })
})
