import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useAuth } from '../auth/AuthContext'
import { supabase } from '../../lib/supabase'

export const MAP_STYLES = ['mercedes', 'dark', 'satellite'] as const
export type MapStyleName = (typeof MAP_STYLES)[number]

export type MapPreferences = {
  mapStyle: MapStyleName
  hillshade: boolean
  is3D: boolean
}

type MapPreferencesContextValue = MapPreferences & {
  updatePreferences: (patch: Partial<MapPreferences>) => Promise<boolean>
}

const STORAGE_KEY = 'nortia.map.preferences'

const DEFAULTS: MapPreferences = {
  mapStyle: 'mercedes',
  hillshade: false,
  is3D: false,
}

const MapPreferencesContext = createContext<MapPreferencesContextValue | null>(null)

function readGuestPreferences(): MapPreferences {
  if (typeof window === 'undefined') return DEFAULTS

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULTS
    const parsed = JSON.parse(raw) as Partial<MapPreferences>
    return {
      mapStyle: MAP_STYLES.includes(parsed.mapStyle as MapStyleName)
        ? (parsed.mapStyle as MapStyleName)
        : DEFAULTS.mapStyle,
      hillshade: Boolean(parsed.hillshade),
      is3D: Boolean(parsed.is3D),
    }
  } catch {
    return DEFAULTS
  }
}

function saveGuestPreferences(preferences: MapPreferences) {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences))
}

export function MapPreferencesProvider({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const [preferences, setPreferences] = useState<MapPreferences>(() =>
    readGuestPreferences(),
  )

  useEffect(() => {
    if (loading) return

    let active = true

    if (!user) {
      setPreferences(readGuestPreferences())
      return () => {
        active = false
      }
    }

    void supabase
      .from('user_settings')
      .select('map_style, map_hillshade, map_3d')
      .eq('user_id', user.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return

        if (error || !data) {
          setPreferences(readGuestPreferences())
          return
        }

        const mapStyle = MAP_STYLES.includes(data.map_style as MapStyleName)
          ? (data.map_style as MapStyleName)
          : DEFAULTS.mapStyle

        setPreferences({
          mapStyle,
          hillshade: Boolean(data.map_hillshade),
          is3D: Boolean(data.map_3d),
        })
      })

    return () => {
      active = false
    }
  }, [loading, user])

  const updatePreferences = useCallback(
    async (patch: Partial<MapPreferences>) => {
      const next: MapPreferences = { ...preferences, ...patch }
      setPreferences(next)
      saveGuestPreferences(next)

      if (!user) return true

      const { error } = await supabase.from('user_settings').upsert(
        {
          user_id: user.id,
          map_style: next.mapStyle,
          map_hillshade: next.hillshade,
          map_3d: next.is3D,
        },
        { onConflict: 'user_id' },
      )

      return !error
    },
    [preferences, user],
  )

  const value = useMemo<MapPreferencesContextValue>(
    () => ({ ...preferences, updatePreferences }),
    [preferences, updatePreferences],
  )

  return (
    <MapPreferencesContext.Provider value={value}>
      {children}
    </MapPreferencesContext.Provider>
  )
}

export function useMapPreferences(): MapPreferencesContextValue {
  const context = useContext(MapPreferencesContext)
  if (!context) {
    throw new Error('useMapPreferences debe usarse dentro de MapPreferencesProvider.')
  }
  return context
}
