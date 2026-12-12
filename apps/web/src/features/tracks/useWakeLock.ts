import { useEffect, useRef, useState } from 'react'

export type WakeLockState = 'unsupported' | 'inactive' | 'active' | 'error'

type WakeLockSentinelLike = {
  released: boolean
  release: () => Promise<void>
  addEventListener: (type: 'release', listener: () => void) => void
  removeEventListener: (type: 'release', listener: () => void) => void
}

type WakeLockNavigator = Navigator & {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>
  }
}

/**
 * Mantiene la pantalla encendida mientras se graba, si el navegador lo permite.
 * En simple: evita que el sistema duerma la pantalla durante el recorrido.
 */
export function useWakeLock(enabled: boolean, active: boolean): WakeLockState {
  const [state, setState] = useState<WakeLockState>('inactive')
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null)
  const activeRef = useRef(active)
  const enabledRef = useRef(enabled)

  useEffect(() => {
    activeRef.current = active
  }, [active])

  useEffect(() => {
    enabledRef.current = enabled
  }, [enabled])

  useEffect(() => {
    const wakeLock =
      typeof navigator === 'undefined'
        ? undefined
        : (navigator as WakeLockNavigator).wakeLock

    if (!enabled || !active) {
      setState((current) =>
        current === 'unsupported' ? 'unsupported' : 'inactive',
      )
      return
    }

    if (!wakeLock) {
      setState('unsupported')
      return
    }

    let cancelled = false

    const release = () => {
      const sentinel = sentinelRef.current
      sentinelRef.current = null
      if (sentinel) void sentinel.release().catch(() => undefined)
    }

    const request = async () => {
      if (
        cancelled ||
        !enabledRef.current ||
        !activeRef.current ||
        document.visibilityState === 'hidden' ||
        sentinelRef.current
      ) {
        return
      }

      try {
        const sentinel = await wakeLock.request('screen')
        if (cancelled) {
          void sentinel.release().catch(() => undefined)
          return
        }

        sentinelRef.current = sentinel
        setState('active')
        sentinel.addEventListener('release', () => {
          sentinelRef.current = null
          if (!cancelled) setState('inactive')
        })
      } catch {
        if (!cancelled) setState('error')
      }
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') void request()
    }

    void request()
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisibility)
      release()
    }
  }, [active, enabled])

  return state
}
