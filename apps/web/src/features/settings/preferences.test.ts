import { describe, expect, it } from 'vitest'
import {
  DEFAULT_PREFERENCES,
  applyPreferences,
  normalizePreferences,
  preferencesFromDatabase,
} from './preferences'

describe('preferencias de ajustes', () => {
  it('mezcla valores guardados con los de fábrica y descarta los inválidos', () => {
    expect(
      normalizePreferences({
        performanceMode: 'detailed',
        a11yTextLarge: true,
        a11yHighContrast: 'sí',
        locationConsent: false,
        profileVisibility: 'public',
      }),
    ).toEqual({
      ...DEFAULT_PREFERENCES,
      performanceMode: 'detailed',
      a11yTextLarge: true,
      locationConsent: false,
      profileVisibility: 'public',
    })

    expect(normalizePreferences(null)).toEqual(DEFAULT_PREFERENCES)
    expect(
      normalizePreferences({ performanceMode: 'turbo' }).performanceMode,
    ).toBe('auto')
    expect(
      normalizePreferences({ profileVisibility: 'amigos' }).profileVisibility,
    ).toBe('private')
  })

  it('convierte las filas de la base en preferencias de la app', () => {
    expect(
      preferencesFromDatabase(
        {
          performance_mode: 'fast',
          a11y_text_large: true,
          a11y_high_contrast: false,
          a11y_reduce_motion: true,
          location_consent: false,
        },
        { profile_visibility: 'public' },
      ),
    ).toEqual({
      performanceMode: 'fast',
      a11yTextLarge: true,
      a11yHighContrast: false,
      a11yReduceMotion: true,
      locationConsent: false,
      profileVisibility: 'public',
    })

    expect(
      preferencesFromDatabase(null, null, {
        ...DEFAULT_PREFERENCES,
        a11yTextLarge: true,
      }).a11yTextLarge,
    ).toBe(true)
  })

  it('aplica los atributos que entiende tokens.css', () => {
    const root = { dataset: {} as DOMStringMap }

    applyPreferences(
      {
        ...DEFAULT_PREFERENCES,
        a11yTextLarge: true,
        a11yHighContrast: true,
        a11yReduceMotion: true,
      },
      root,
    )

    expect(root.dataset.textSize).toBe('large')
    expect(root.dataset.contrast).toBe('high')
    expect(root.dataset.reduceMotion).toBe('true')

    applyPreferences(DEFAULT_PREFERENCES, root)
    expect(root.dataset.textSize).toBe('normal')
    expect(root.dataset.contrast).toBe('normal')
    expect(root.dataset.reduceMotion).toBe('false')
  })
})
