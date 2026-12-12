import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { offlineStaleTime } from '../../lib/queryClient'
import { useAuth } from '../auth/AuthContext'
import { supabase } from '../../lib/supabase'
import { parseVehicleProfile } from './schema'
import {
  EMPTY_VEHICLE_PROFILE,
  type VehicleProfile,
} from './types'

export const VEHICLE_PROFILE_QUERY_KEY = 'vehicle-profile'

export function useVehicleProfile() {
  const { user, loading: authLoading } = useAuth()

  const query = useQuery({
    queryKey: [VEHICLE_PROFILE_QUERY_KEY, user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      if (!user) return {}

      const { data, error } = await supabase
        .from('user_settings')
        .select('vehicle_profile')
        .eq('user_id', user.id)
        .maybeSingle()

      if (error) throw error
      return parseVehicleProfile(data?.vehicle_profile)
    },
    staleTime: offlineStaleTime(0),
  })

  return {
    profile: query.data ?? EMPTY_VEHICLE_PROFILE,
    // Mientras Auth resuelve la sesión, el perfil todavía no puede consultarse.
    loading: authLoading || query.isLoading,
    error: query.error,
  }
}

export function useUpdateVehicleProfile() {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (profile: VehicleProfile) => {
      if (!user) throw new Error('notAuthenticated')

      const { error } = await supabase.from('user_settings').upsert(
        {
          user_id: user.id,
          vehicle_profile: profile,
        },
        { onConflict: 'user_id' },
      )

      if (error) throw error
      return profile
    },
    onSuccess: (profile) => {
      queryClient.setQueryData(
        [VEHICLE_PROFILE_QUERY_KEY, user?.id],
        profile,
      )
    },
  })
}
