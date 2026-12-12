import { useEffect, useRef } from 'react'
import { useAuth } from '../features/auth/AuthContext'
import { clearPlacePhotoCache } from '../features/places/photoCache'
import { queryClient, queryPersister } from './queryClient'

/**
 * La caché persistida puede contener lugares de otra cuenta. Al cerrar sesión
 * o cambiar de usuario, la borramos para no dejar datos personales en disco.
 */
export function QueryCacheReset() {
  const { user, loading } = useAuth()
  const previousUserId = useRef<string | null | undefined>(undefined)

  useEffect(() => {
    if (loading) return

    const nextUserId = user?.id ?? null

    if (previousUserId.current === undefined) {
      previousUserId.current = nextUserId
      return
    }

    if (previousUserId.current === nextUserId) return

    previousUserId.current = nextUserId
    queryClient.clear()
    void queryPersister.removeClient()
    void clearPlacePhotoCache()
  }, [loading, user?.id])

  return null
}
