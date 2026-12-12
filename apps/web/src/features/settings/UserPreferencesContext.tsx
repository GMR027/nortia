import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useAuth } from '../auth/AuthContext'
import { supabase } from '../../lib/supabase'
import {
  DEFAULT_PREFERENCES,
  applyPreferences,
  persistPreferences,
  preferencesFromDatabase,
  readLocalPreferences,
  type ProfilePreferencesRow,
  type UserPreferences,
  type UserSettingsRow,
} from './preferences'

type UserPreferencesContextValue = {
  preferences: UserPreferences
  loading: boolean
  updatePreferences: (patch: Partial<UserPreferences>) => Promise<boolean>
  refreshPreferences: () => Promise<void>
}

const UserPreferencesContext =
  createContext<UserPreferencesContextValue | null>(null)

export function UserPreferencesProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth()
  const [preferences, setPreferences] = useState<UserPreferences>(
    readLocalPreferences,
  )
  const [loading, setLoading] = useState(true)
  const preferencesRef = useRef(preferences)

  const commit = useCallback((next: UserPreferences) => {
    preferencesRef.current = next
    applyPreferences(next)
    persistPreferences(next)
    setPreferences(next)
  }, [])

  const load = useCallback(async () => {
    if (!user) {
      commit(readLocalPreferences())
      setLoading(false)
      return
    }

    setLoading(true)

    try {
      const [settingsResult, profileResult] = await Promise.all([
        supabase
          .from('user_settings')
          .select(
            'performance_mode,a11y_text_large,a11y_high_contrast,a11y_reduce_motion,location_consent',
          )
          .eq('user_id', user.id)
          .maybeSingle(),
        supabase
          .from('profiles')
          .select('profile_visibility')
          .eq('id', user.id)
          .maybeSingle(),
      ])

      if (settingsResult.error && settingsResult.error.code !== 'PGRST116') {
        return
      }

      if (profileResult.error && profileResult.error.code !== 'PGRST116') {
        return
      }

      const next = preferencesFromDatabase(
        settingsResult.data as UserSettingsRow | null,
        profileResult.data as ProfilePreferencesRow | null,
        preferencesRef.current,
      )
      commit(next)
    } finally {
      setLoading(false)
    }
  }, [commit, user?.id])

  useEffect(() => {
    if (authLoading) return
    void load()
  }, [authLoading, load])

  const updatePreferences = useCallback(
    async (patch: Partial<UserPreferences>): Promise<boolean> => {
      const previous = preferencesRef.current
      const next = { ...previous, ...patch }
      commit(next)

      if (!user) return true

      const settingsPatch: Record<string, unknown> = {}
      if (patch.performanceMode !== undefined) {
        settingsPatch.performance_mode = patch.performanceMode
      }
      if (patch.a11yTextLarge !== undefined) {
        settingsPatch.a11y_text_large = patch.a11yTextLarge
      }
      if (patch.a11yHighContrast !== undefined) {
        settingsPatch.a11y_high_contrast = patch.a11yHighContrast
      }
      if (patch.a11yReduceMotion !== undefined) {
        settingsPatch.a11y_reduce_motion = patch.a11yReduceMotion
      }
      if (patch.locationConsent !== undefined) {
        settingsPatch.location_consent = patch.locationConsent
      }

      try {
        const requests: Array<PromiseLike<{ error: { message: string } | null }>> =
          []

        if (Object.keys(settingsPatch).length > 0) {
          requests.push(
            supabase
              .from('user_settings')
              .upsert(
                { user_id: user.id, ...settingsPatch },
                { onConflict: 'user_id' },
              ),
          )
        }

        if (patch.profileVisibility !== undefined) {
          requests.push(
            supabase
              .from('profiles')
              .update({ profile_visibility: patch.profileVisibility })
              .eq('id', user.id),
          )
        }

        const results = await Promise.all(requests)
        if (results.some((result) => result.error)) {
          throw new Error('settings_save_failed')
        }

        return true
      } catch {
        commit(previous)
        return false
      }
    },
    [commit, user?.id],
  )

  const value = useMemo(
    () => ({
      preferences,
      loading,
      updatePreferences,
      refreshPreferences: load,
    }),
    [loading, load, preferences, updatePreferences],
  )

  return (
    <UserPreferencesContext.Provider value={value}>
      {children}
    </UserPreferencesContext.Provider>
  )
}

export function useUserPreferences(): UserPreferencesContextValue {
  const context = useContext(UserPreferencesContext)
  if (!context) {
    throw new Error(
      'useUserPreferences debe usarse dentro de <UserPreferencesProvider>.',
    )
  }
  return context
}

export { DEFAULT_PREFERENCES }
