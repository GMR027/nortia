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
import { DEFAULT_ACTIVE_LAYERS } from '../pois/categories'
import {
  MAP_MARKER_SIZE_DEFAULT,
  normalizeMapMarkerSize,
} from './markerSize'
import { resolveMapStyle } from './mapStyleSchedule'
import {
  normalizeMapColorProfileList,
  type MapColorProfile,
} from './mapStyleProfiles'

export const MAP_STYLES = ['mercedes', 'dark', 'satellite'] as const
export type MapStyleName = (typeof MAP_STYLES)[number]
export const MAP_STYLE_PREFERENCES = ['auto', ...MAP_STYLES] as const
export type MapStylePreference = (typeof MAP_STYLE_PREFERENCES)[number]

export type MapPreferences = {
  mapStyle: MapStylePreference
  colorProfiles: MapColorProfile[]
  activeColorProfileId: string | null
  hillshade: boolean
  is3D: boolean
  immersive3D: boolean
  activeLayers: string[]
  markerSize: number
}

type MapPreferencesContextValue = MapPreferences & {
  /** Estilo base realmente aplicado (resuelve `auto` y el perfil activo). */
  resolvedMapStyle: MapStyleName
  /** Perfil de color activo, si existe y tiene un id válido. */
  activeColorProfile: MapColorProfile | null
  updatePreferences: (patch: Partial<MapPreferences>) => Promise<boolean>
}

const STORAGE_KEY = 'nortia.map.preferences'

const DEFAULTS: MapPreferences = {
  mapStyle: 'auto',
  colorProfiles: [],
  activeColorProfileId: null,
  hillshade: false,
  is3D: false,
  immersive3D: false,
  activeLayers: [...DEFAULT_ACTIVE_LAYERS],
  markerSize: MAP_MARKER_SIZE_DEFAULT,
}

const MapPreferencesContext = createContext<MapPreferencesContextValue | null>(null)

function readActiveLayers(value: unknown): string[] {
  if (!Array.isArray(value)) return [...DEFAULT_ACTIVE_LAYERS]

  return [
    ...new Set(
      value.filter(
        (item): item is string => typeof item === 'string' && item.trim().length > 0,
      ),
    ),
  ]
}

function readGuestPreferences(): MapPreferences {
  if (typeof window === 'undefined') return DEFAULTS

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULTS
    const parsed = JSON.parse(raw) as Partial<MapPreferences>
    const colorProfiles = normalizeMapColorProfileList(parsed.colorProfiles)
    const storedActiveId =
      typeof parsed.activeColorProfileId === 'string'
        ? parsed.activeColorProfileId
        : null
    const activeColorProfileId = colorProfiles.some(
      (profile) => profile.id === storedActiveId,
    )
      ? storedActiveId
      : null
    return {
      mapStyle: MAP_STYLE_PREFERENCES.includes(
        parsed.mapStyle as MapStylePreference,
      )
        ? (parsed.mapStyle as MapStylePreference)
        : DEFAULTS.mapStyle,
      colorProfiles,
      activeColorProfileId,
      hillshade: Boolean(parsed.hillshade),
      is3D: Boolean(parsed.is3D),
      immersive3D: Boolean(parsed.immersive3D),
      activeLayers: readActiveLayers(parsed.activeLayers),
      markerSize: normalizeMapMarkerSize(parsed.markerSize),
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
  const [clock, setClock] = useState(() => Date.now())
  const preferencesRef = useRef(preferences)
  const saveQueueRef = useRef<Promise<unknown>>(Promise.resolve())

  useEffect(() => {
    const update = () => setClock(Date.now())
    const timer = window.setInterval(update, 60_000)
    document.addEventListener('visibilitychange', update)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])

  const commitPreferences = useCallback((next: MapPreferences) => {
    preferencesRef.current = next
    setPreferences(next)
  }, [])

  useEffect(() => {
    if (loading) return

    let active = true

    if (!user) {
      commitPreferences(readGuestPreferences())
      return () => {
        active = false
      }
    }

    void supabase
      .from('user_settings')
      .select(
        'map_style, map_color_profiles, map_color_profile_id, map_hillshade, map_3d, map_3d_immersive, active_layers, map_marker_size',
      )
      .eq('user_id', user.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return

        if (error || !data) {
          commitPreferences(readGuestPreferences())
          return
        }

        const mapStyle = MAP_STYLE_PREFERENCES.includes(
          data.map_style as MapStylePreference,
        )
          ? (data.map_style as MapStylePreference)
          : DEFAULTS.mapStyle

        const colorProfiles = normalizeMapColorProfileList(
          data.map_color_profiles,
        )
        const rawActiveId =
          typeof data.map_color_profile_id === 'string'
            ? data.map_color_profile_id
            : null
        const activeColorProfileId = colorProfiles.some(
          (profile) => profile.id === rawActiveId,
        )
          ? rawActiveId
          : null
        commitPreferences({
          mapStyle,
          colorProfiles,
          activeColorProfileId,
          hillshade: Boolean(data.map_hillshade),
          is3D: Boolean(data.map_3d),
          immersive3D: Boolean(data.map_3d_immersive),
          activeLayers: readActiveLayers(data.active_layers),
          markerSize: normalizeMapMarkerSize(data.map_marker_size),
        })
      })

    return () => {
      active = false
    }
  }, [commitPreferences, loading, user])

  const updatePreferences = useCallback(
    async (patch: Partial<MapPreferences>) => {
      const next: MapPreferences = { ...preferencesRef.current, ...patch }
      commitPreferences(next)
      saveGuestPreferences(next)

      if (!user) return true

      const save = async () => {
        const { error } = await supabase.from('user_settings').upsert(
          {
            user_id: user.id,
            map_style: next.mapStyle,
            map_color_profiles: next.colorProfiles,
            map_color_profile_id: next.activeColorProfileId,
            map_hillshade: next.hillshade,
            map_3d: next.is3D,
            map_3d_immersive: next.immersive3D,
            active_layers: next.activeLayers,
            map_marker_size: next.markerSize,
          },
          { onConflict: 'user_id' },
        )
        return !error
      }

      // Las escrituras van en fila para que dos toques rápidos no se pisen.
      const result = saveQueueRef.current.then(save, save)
      saveQueueRef.current = result.then(
        () => undefined,
        () => undefined,
      )
      return result
    },
    [commitPreferences, user],
  )

  const activeColorProfile = useMemo(
    () =>
      preferences.colorProfiles.find(
        (profile) => profile.id === preferences.activeColorProfileId,
      ) ?? null,
    [preferences.activeColorProfileId, preferences.colorProfiles],
  )

  const resolvedMapStyle = useMemo(
    () =>
      activeColorProfile
        ? activeColorProfile.baseStyle
        : resolveMapStyle(preferences.mapStyle, new Date(clock)),
    [activeColorProfile, clock, preferences.mapStyle],
  )

  const value = useMemo<MapPreferencesContextValue>(
    () => ({
      ...preferences,
      resolvedMapStyle,
      activeColorProfile,
      updatePreferences,
    }),
    [preferences, resolvedMapStyle, activeColorProfile, updatePreferences],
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
