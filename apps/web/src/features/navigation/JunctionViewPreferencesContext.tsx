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
  DEFAULT_JUNCTION_VIEW_SETTINGS,
  parseJunctionViewSettings,
  type JunctionViewSettings,
} from './junctionView'

type JunctionViewPreferencesContextValue = JunctionViewSettings & {
  ready: boolean
  updateSettings: (patch: Partial<JunctionViewSettings>) => Promise<boolean>
}

const STORAGE_KEY = 'nortia.junctionView.settings'

function readGuestSettings(): JunctionViewSettings {
  if (typeof window === 'undefined') return DEFAULT_JUNCTION_VIEW_SETTINGS

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_JUNCTION_VIEW_SETTINGS
    return parseJunctionViewSettings(JSON.parse(raw))
  } catch {
    return DEFAULT_JUNCTION_VIEW_SETTINGS
  }
}

function saveGuestSettings(settings: JunctionViewSettings) {
  if (typeof window === 'undefined') return

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // Si el navegador bloquea el almacenamiento, la sesión sigue en memoria.
  }
}

const JunctionViewPreferencesContext =
  createContext<JunctionViewPreferencesContextValue | null>(null)

export function JunctionViewPreferencesProvider({
  children,
}: {
  children: ReactNode
}) {
  const { user, loading } = useAuth()
  const [settings, setSettings] = useState<JunctionViewSettings>(() =>
    readGuestSettings(),
  )
  const [ready, setReady] = useState(() => !loading && !user)
  const settingsRef = useRef(settings)
  const saveQueueRef = useRef<Promise<unknown>>(Promise.resolve())

  const commit = useCallback((next: JunctionViewSettings) => {
    settingsRef.current = next
    setSettings(next)
  }, [])

  useEffect(() => {
    if (loading) {
      setReady(false)
      return
    }

    let active = true

    if (!user) {
      commit(readGuestSettings())
      setReady(true)
      return () => {
        active = false
      }
    }

    setReady(false)

    void supabase
      .from('user_settings')
      .select(
        'junction_view_mode, junction_view_layout, junction_view_trigger, junction_view_distance_m, junction_view_duration',
      )
      .eq('user_id', user.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return

        if (error || !data) {
          commit(readGuestSettings())
          setReady(true)
          return
        }

        commit(
          parseJunctionViewSettings({
            mode: data.junction_view_mode,
            layout: data.junction_view_layout,
            trigger: data.junction_view_trigger,
            distanceM: data.junction_view_distance_m,
            duration: data.junction_view_duration,
          }),
        )
        setReady(true)
      })

    return () => {
      active = false
    }
  }, [commit, loading, user])

  const updateSettings = useCallback(
    async (patch: Partial<JunctionViewSettings>) => {
      const next = parseJunctionViewSettings({
        ...settingsRef.current,
        ...patch,
      })
      commit(next)
      saveGuestSettings(next)

      if (!user) return true

      const save = async () => {
        const { error } = await supabase.from('user_settings').upsert(
          {
            user_id: user.id,
            junction_view_mode: next.mode,
            junction_view_layout: next.layout,
            junction_view_trigger: next.trigger,
            junction_view_distance_m: next.distanceM,
            junction_view_duration: next.duration,
          },
          { onConflict: 'user_id' },
        )
        return !error
      }

      const result = saveQueueRef.current.then(save, save)
      saveQueueRef.current = result.then(
        () => undefined,
        () => undefined,
      )
      return result
    },
    [commit, user],
  )

  const value = useMemo<JunctionViewPreferencesContextValue>(
    () => ({ ...settings, ready, updateSettings }),
    [ready, settings, updateSettings],
  )

  return (
    <JunctionViewPreferencesContext.Provider value={value}>
      {children}
    </JunctionViewPreferencesContext.Provider>
  )
}

export function useJunctionViewPreferences(): JunctionViewPreferencesContextValue {
  const context = useContext(JunctionViewPreferencesContext)
  if (!context) {
    throw new Error(
      'useJunctionViewPreferences debe usarse dentro de JunctionViewPreferencesProvider.',
    )
  }
  return context
}
