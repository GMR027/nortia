import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../auth/AuthContext'
import { fetchSavedPlace, fetchSavedPlaces } from './api'
import { createSignedPhotoUrls } from './photos'

export function useSavedPlaces() {
  const { user, isVerified } = useAuth()

  return useQuery({
    queryKey: ['saved-places', user?.id],
    queryFn: fetchSavedPlaces,
    enabled: Boolean(user) && isVerified,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  })
}

export function useSavedPlace(id: string | undefined) {
  return useQuery({
    queryKey: ['saved-place', id],
    queryFn: () => fetchSavedPlace(id as string),
    enabled: Boolean(id),
    staleTime: 30_000,
  })
}

export function usePlacePhotoUrls(paths: string[]) {
  const uniquePaths = [...new Set(paths.filter(Boolean))].sort()

  return useQuery({
    queryKey: ['place-photo-urls', uniquePaths],
    queryFn: () => createSignedPhotoUrls(uniquePaths),
    enabled: uniquePaths.length > 0,
    staleTime: 50 * 60_000,
    gcTime: 60 * 60_000,
    refetchOnWindowFocus: false,
  })
}
