import { useQuery } from '@tanstack/react-query'
import { APP_VERSION, isVersionBelow } from '../../lib/version'
import { fetchVersionSettings } from './api'
import { VERSION_SETTINGS_QUERY_KEY } from './types'

export function useVersionCheck() {
  const query = useQuery({
    queryKey: [VERSION_SETTINGS_QUERY_KEY],
    queryFn: fetchVersionSettings,
    staleTime: 30_000,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  })

  const minSupportedVersion = query.data?.minSupportedVersion ?? null
  const currentVersion = query.data?.currentVersion ?? null
  const requiresUpdate = Boolean(
    minSupportedVersion && isVersionBelow(APP_VERSION, minSupportedVersion),
  )

  return {
    appVersion: APP_VERSION,
    currentVersion,
    minSupportedVersion,
    requiresUpdate,
    loading: query.isLoading,
    error: query.error,
  }
}
