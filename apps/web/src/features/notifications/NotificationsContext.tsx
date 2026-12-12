import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../auth/AuthContext'
import {
  fetchNotificationPreferences,
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  updateNotificationPreferences,
} from './api'
import {
  defaultNotificationPreferences,
  unreadCount,
  visibleNotifications,
} from './preferences'
import {
  getPushStatus,
  subscribeToPush,
  unsubscribeFromPush,
  type PushStatus,
} from './push'
import {
  NOTIFICATION_PREFERENCE_QUERY_KEY,
  NOTIFICATION_QUERY_KEY,
  type NotificationPreferences,
  type NotificationRow,
} from './types'

type PreferencesPatch = Partial<
  Pick<
    NotificationPreferences,
    | 'push_enabled'
    | 'notify_system'
    | 'notify_traffic'
    | 'notify_updates'
    | 'notify_social'
    | 'notify_promotions'
    | 'quiet_hours_enabled'
    | 'quiet_hours_timezone'
    | 'quiet_hours_start'
    | 'quiet_hours_end'
  >
>

type Result = { ok: boolean; error: string | null }

type NotificationsContextValue = {
  notifications: NotificationRow[]
  visible: NotificationRow[]
  preferences: NotificationPreferences | null
  unread: number
  loading: boolean
  preferencesLoading: boolean
  error: string | null
  preferencesError: string | null
  pushStatus: PushStatus
  pushBusy: boolean
  refresh: () => Promise<void>
  markRead: (notificationId: string) => Promise<void>
  markAllRead: () => Promise<void>
  savePreferences: (patch: PreferencesPatch) => Promise<Result>
  setPushEnabled: (enabled: boolean) => Promise<Result>
  enableDevicePush: () => Promise<Result>
  disableDevicePush: () => Promise<Result>
  refreshPushStatus: () => Promise<void>
}

const EMPTY_PUSH: PushStatus = {
  supported: false,
  configured: false,
  permission: 'unsupported',
  subscribed: false,
  endpoint: null,
  error: null,
}

const NotificationsContext = createContext<NotificationsContextValue | null>(
  null,
)

function mergeNotification(
  current: NotificationRow[] | undefined,
  incoming: NotificationRow,
): NotificationRow[] {
  if (!current) return [incoming]
  const exists = current.some((item) => item.id === incoming.id)
  if (!exists) return [incoming, ...current]
  return current.map((item) => (item.id === incoming.id ? incoming : item))
}

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const queryClient = useQueryClient()
  const [pushStatus, setPushStatus] = useState<PushStatus>(EMPTY_PUSH)
  const [pushBusy, setPushBusy] = useState(false)

  const notificationsQuery = useQuery({
    queryKey: [NOTIFICATION_QUERY_KEY, userId],
    queryFn: () => fetchNotifications(userId as string),
    enabled: Boolean(userId),
    staleTime: 15_000,
    refetchOnWindowFocus: true,
  })

  const preferencesQuery = useQuery({
    queryKey: [NOTIFICATION_PREFERENCE_QUERY_KEY, userId],
    queryFn: () => fetchNotificationPreferences(userId as string),
    enabled: Boolean(userId),
    staleTime: 60_000,
  })

  const notifications = useMemo(
    () => notificationsQuery.data ?? [],
    [notificationsQuery.data],
  )

  const preferences = useMemo(() => {
    if (!userId) return null
    return (
      preferencesQuery.data ?? defaultNotificationPreferences(userId)
    )
  }, [preferencesQuery.data, userId])

  const visible = useMemo(
    () => visibleNotifications(notifications, preferences),
    [notifications, preferences],
  )

  const unread = useMemo(
    () => unreadCount(notifications, preferences),
    [notifications, preferences],
  )

  const loading =
    Boolean(userId) &&
    (notificationsQuery.isLoading || preferencesQuery.isLoading)

  const preferencesLoading = Boolean(userId) && preferencesQuery.isLoading

  const error = notificationsQuery.error
    ? 'notifications:loadError'
    : null

  const preferencesError = preferencesQuery.error
    ? 'notifications:preferencesLoadError'
    : null

  useEffect(() => {
    if (!userId) return

    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`,
        },
        (payload: RealtimePostgresChangesPayload<NotificationRow>) => {
          const incoming = payload.new as NotificationRow
          if (!incoming?.id) return
          queryClient.setQueryData<NotificationRow[]>(
            [NOTIFICATION_QUERY_KEY, userId],
            (current) => mergeNotification(current, incoming),
          )
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`,
        },
        (payload: RealtimePostgresChangesPayload<NotificationRow>) => {
          const incoming = payload.new as NotificationRow
          if (!incoming?.id) return
          queryClient.setQueryData<NotificationRow[]>(
            [NOTIFICATION_QUERY_KEY, userId],
            (current) => mergeNotification(current, incoming),
          )
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`,
        },
        (payload: RealtimePostgresChangesPayload<NotificationRow>) => {
          const removedId = (payload.old as Partial<NotificationRow>)?.id
          if (!removedId) return
          queryClient.setQueryData<NotificationRow[]>(
            [NOTIFICATION_QUERY_KEY, userId],
            (current) =>
              (current ?? []).filter((item) => item.id !== removedId),
          )
        },
      )
      .on('system', { event: '*' }, (payload) => {
        // El canal se une antes de que PostgreSQL confirme la suscripción.
        // Refrescamos al recibir esa confirmación para no perder avisos
        // insertados en ese pequeño intervalo.
        if (
          (payload as { extension?: string; status?: string }).extension ===
            'postgres_changes' &&
          (payload as { status?: string }).status === 'ok'
        ) {
          void queryClient.invalidateQueries({
            queryKey: [NOTIFICATION_QUERY_KEY, userId],
          })
        }
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          void queryClient.invalidateQueries({
            queryKey: [NOTIFICATION_QUERY_KEY, userId],
          })
        }
      })

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [queryClient, userId])

  useEffect(() => {
    let active = true

    if (!userId) {
      setPushStatus(EMPTY_PUSH)
      return
    }

    void getPushStatus()
      .then((status) => {
        if (active) setPushStatus(status)
      })
      .catch(() => {
        if (active) setPushStatus({ ...EMPTY_PUSH, error: 'push_status_error' })
      })

    return () => {
      active = false
    }
  }, [userId])

  const refresh = useCallback(async () => {
    await Promise.all([
      notificationsQuery.refetch(),
      preferencesQuery.refetch(),
    ])
  }, [notificationsQuery, preferencesQuery])

  const markRead = useCallback(
    async (notificationId: string) => {
      if (!userId) return
      const readAt = await markNotificationRead(notificationId)
      const timestamp = readAt ?? new Date().toISOString()
      queryClient.setQueryData<NotificationRow[]>(
        [NOTIFICATION_QUERY_KEY, userId],
        (current) =>
          (current ?? []).map((item) =>
            item.id === notificationId && !item.read_at
              ? { ...item, read_at: timestamp }
              : item,
          ),
      )
    },
    [queryClient, userId],
  )

  const markAllRead = useCallback(async () => {
    if (!userId) return
    const readIds = new Set(await markAllNotificationsRead(userId))
    const timestamp = new Date().toISOString()
    queryClient.setQueryData<NotificationRow[]>(
      [NOTIFICATION_QUERY_KEY, userId],
      (current) =>
        (current ?? []).map((item) =>
          readIds.has(item.id) && !item.read_at
            ? { ...item, read_at: timestamp }
            : item,
        ),
    )
  }, [queryClient, userId])

  const savePreferences = useCallback(
    async (patch: PreferencesPatch): Promise<Result> => {
      if (!userId) {
        return { ok: false, error: 'notifications:preferencesError' }
      }

      try {
        const updated = await updateNotificationPreferences(userId, patch)
        queryClient.setQueryData(
          [NOTIFICATION_PREFERENCE_QUERY_KEY, userId],
          updated,
        )
        return { ok: true, error: null }
      } catch {
        return { ok: false, error: 'notifications:preferencesError' }
      }
    },
    [queryClient, userId],
  )

  const refreshPushStatus = useCallback(async () => {
    try {
      setPushStatus(await getPushStatus())
    } catch {
      setPushStatus({ ...EMPTY_PUSH, error: 'push_status_error' })
    }
  }, [])

  const setPushEnabled = useCallback(
    async (enabled: boolean): Promise<Result> => {
      if (!userId) {
        return { ok: false, error: 'notifications:preferencesError' }
      }

      setPushBusy(true)
      try {
        if (!enabled) {
          setPushStatus(await unsubscribeFromPush())
        }
        return await savePreferences({ push_enabled: enabled })
      } finally {
        setPushBusy(false)
      }
    },
    [savePreferences, userId],
  )

  const enableDevicePush = useCallback(async (): Promise<Result> => {
    setPushBusy(true)
    try {
      const status = await subscribeToPush()
      setPushStatus(status)
      if (!status.subscribed) {
        return {
          ok: false,
          error:
            status.error === 'push_permission_denied'
              ? 'notifications:pushPermissionDenied'
              : status.error === 'push_permission_dismissed'
                ? 'notifications:pushPermissionDismissed'
                : status.error === 'push_not_configured'
                  ? 'notifications:pushNotConfigured'
                  : 'notifications:pushError',
        }
      }
      return { ok: true, error: null }
    } catch {
      await refreshPushStatus()
      return { ok: false, error: 'notifications:pushError' }
    } finally {
      setPushBusy(false)
    }
  }, [refreshPushStatus])

  const disableDevicePush = useCallback(async (): Promise<Result> => {
    setPushBusy(true)
    try {
      setPushStatus(await unsubscribeFromPush())
      return { ok: true, error: null }
    } catch {
      await refreshPushStatus()
      return { ok: false, error: 'notifications:pushError' }
    } finally {
      setPushBusy(false)
    }
  }, [refreshPushStatus])

  const value = useMemo<NotificationsContextValue>(
    () => ({
      notifications,
      visible,
      preferences,
      unread,
      loading,
      preferencesLoading,
      error,
      preferencesError,
      pushStatus,
      pushBusy,
      refresh,
      markRead,
      markAllRead,
      savePreferences,
      setPushEnabled,
      enableDevicePush,
      disableDevicePush,
      refreshPushStatus,
    }),
    [
      notifications,
      visible,
      preferences,
      unread,
      loading,
      preferencesLoading,
      error,
      preferencesError,
      pushStatus,
      pushBusy,
      refresh,
      markRead,
      markAllRead,
      savePreferences,
      setPushEnabled,
      enableDevicePush,
      disableDevicePush,
      refreshPushStatus,
    ],
  )

  return (
    <NotificationsContext.Provider value={value}>
      {children}
    </NotificationsContext.Provider>
  )
}

export function useNotifications(): NotificationsContextValue {
  const context = useContext(NotificationsContext)
  if (!context) {
    throw new Error(
      'useNotifications debe usarse dentro de <NotificationsProvider>.',
    )
  }
  return context
}
