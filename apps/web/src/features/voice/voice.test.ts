import { describe, expect, it } from 'vitest'
import {
  isLaterStage,
  smoothSpeed,
  voiceDistances,
  voicePrefix,
  voiceStageFor,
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

  it('sin velocidad anuncia a 1 km, 300 m y 30 m', () => {
    expect(voiceStageFor(1_001)).toBeNull()
    expect(voiceStageFor(1_000)).toBe('far')
    expect(voiceStageFor(501)).toBe('far')
    expect(voiceStageFor(500)).toBeNull()
    expect(voiceStageFor(300)).toBe('approach')
    expect(voiceStageFor(31)).toBe('approach')
    expect(voiceStageFor(30)).toBe('now')
    expect(voiceStageFor(0)).toBe('now')
    expect(voiceStageFor(-1)).toBeNull()
    expect(voiceStageFor(Number.NaN)).toBeNull()
  })

  it('adapta la antelación a la velocidad', () => {
    expect(voiceDistances(1.4)).toEqual({ far: null, approach: 60, now: 15 })
    const city = voiceDistances(40 / 3.6)
    expect(city.far).toBe(1_000)
    expect(city.approach).toBeCloseTo(222, 0)
    expect(city.now).toBeCloseTo(44, 0)
    const highway = voiceDistances(110 / 3.6)
    expect(highway.far).toBeCloseTo(1_833, 0)
    expect(highway.approach).toBe(600)
    expect(highway.now).toBe(120)

    expect(voiceStageFor(900, 1.4)).toBeNull()
    expect(voiceStageFor(1_700, 110 / 3.6)).toBe('far')
    expect(voiceStageFor(700, 110 / 3.6)).toBeNull()
  })

  it('no repite ni retrocede de aviso', () => {
    expect(isLaterStage('far', undefined)).toBe(true)
    expect(isLaterStage('approach', 'far')).toBe(true)
    expect(isLaterStage('approach', 'approach')).toBe(false)
    expect(isLaterStage('approach', 'now')).toBe(false)
  })

  it('suaviza la velocidad y la conserva al detenerse', () => {
    expect(smoothSpeed(null, null)).toBeNull()
    expect(smoothSpeed(null, 0)).toBeNull()
    expect(smoothSpeed(null, 10)).toBe(10)
    expect(smoothSpeed(10, 20)).toBeCloseTo(14)
    expect(smoothSpeed(10, 0)).toBe(10)
    expect(smoothSpeed(10, undefined)).toBe(10)
  })

  it('redondea los prefijos naturales', () => {
    expect(voicePrefix(110, 'now')).toEqual({ key: 'voiceNow' })
    expect(voicePrefix(347, 'approach')).toEqual({
      key: 'voiceInMeters',
      options: { distance: 350 },
    })
    expect(voicePrefix(58, 'approach')).toEqual({
      key: 'voiceInMeters',
      options: { distance: 60 },
    })
    expect(voicePrefix(1_000, 'far')).toEqual({ key: 'voiceInKilometer' })
    expect(voicePrefix(1_500, 'far')).toEqual({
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
