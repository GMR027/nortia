import {
  deletePushSubscription,
  registerPushSubscription,
} from './api'

export type PushStatus = {
  supported: boolean
  configured: boolean
  permission: NotificationPermission | 'unsupported'
  subscribed: boolean
  endpoint: string | null
  error: string | null
}

export function pushSupportAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  )
}

export function vapidPublicKey(): string {
  return import.meta.env.VITE_VAPID_PUBLIC_KEY?.trim() ?? ''
}

export function base64UrlToUint8Array(value: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (value.length % 4)) % 4)
  const base64 = (value + padding)
    .replace(/-/g, '+')
    .replace(/_/g, '/')
  const raw = globalThis.atob(base64)
  const bytes = new Uint8Array(raw.length)

  for (let index = 0; index < raw.length; index += 1) {
    bytes[index] = raw.charCodeAt(index)
  }

  return bytes
}

async function currentRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null
  return (await navigator.serviceWorker.getRegistration()) ?? null
}

async function ensurePushServiceWorker(): Promise<ServiceWorkerRegistration> {
  if (!('serviceWorker' in navigator)) {
    throw new Error('push_unsupported')
  }

  const existing = await navigator.serviceWorker.getRegistration()
  if (existing) return existing

  await navigator.serviceWorker.register('/sw.js?cache=0')
  return navigator.serviceWorker.ready
}

export async function getPushStatus(): Promise<PushStatus> {
  const supported = pushSupportAvailable()
  const configured = Boolean(vapidPublicKey())

  if (!supported) {
    return {
      supported: false,
      configured,
      permission: 'unsupported',
      subscribed: false,
      endpoint: null,
      error: null,
    }
  }

  const registration = await currentRegistration()
  const subscription = registration
    ? await registration.pushManager.getSubscription()
    : null

  return {
    supported: true,
    configured,
    permission: Notification.permission,
    subscribed: Boolean(subscription),
    endpoint: subscription?.endpoint ?? null,
    error: null,
  }
}

export async function subscribeToPush(): Promise<PushStatus> {
  if (!pushSupportAvailable()) {
    return {
      supported: false,
      configured: Boolean(vapidPublicKey()),
      permission: 'unsupported',
      subscribed: false,
      endpoint: null,
      error: 'push_unsupported',
    }
  }

  const key = vapidPublicKey()
  if (!key) {
    return {
      supported: true,
      configured: false,
      permission: Notification.permission,
      subscribed: false,
      endpoint: null,
      error: 'push_not_configured',
    }
  }

  if (Notification.permission === 'denied') {
    return {
      supported: true,
      configured: true,
      permission: 'denied',
      subscribed: false,
      endpoint: null,
      error: 'push_permission_denied',
    }
  }

  const permission =
    Notification.permission === 'granted'
      ? 'granted'
      : await Notification.requestPermission()

  if (permission !== 'granted') {
    return {
      supported: true,
      configured: true,
      permission,
      subscribed: false,
      endpoint: null,
      error:
        permission === 'denied'
          ? 'push_permission_denied'
          : 'push_permission_dismissed',
    }
  }

  const registration = await ensurePushServiceWorker()
  let subscription = await registration.pushManager.getSubscription()

  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: base64UrlToUint8Array(key),
    })
  }

  const serialized = subscription.toJSON()
  if (!serialized.endpoint || !serialized.keys?.p256dh || !serialized.keys?.auth) {
    throw new Error('push_subscription_incomplete')
  }

  try {
    await registerPushSubscription({
      endpoint: serialized.endpoint,
      p256dh: serialized.keys.p256dh,
      auth: serialized.keys.auth,
      userAgent: navigator.userAgent,
    })
  } catch (error) {
    await subscription.unsubscribe().catch(() => undefined)
    throw error
  }

  return {
    supported: true,
    configured: true,
    permission: 'granted',
    subscribed: true,
    endpoint: subscription.endpoint,
    error: null,
  }
}

export async function unsubscribeFromPush(): Promise<PushStatus> {
  const supported = pushSupportAvailable()
  const configured = Boolean(vapidPublicKey())

  if (!supported) {
    return {
      supported: false,
      configured,
      permission: 'unsupported',
      subscribed: false,
      endpoint: null,
      error: null,
    }
  }

  const registration = await currentRegistration()
  const subscription = registration
    ? await registration.pushManager.getSubscription()
    : null

  if (!subscription) {
    return {
      supported: true,
      configured,
      permission: Notification.permission,
      subscribed: false,
      endpoint: null,
      error: null,
    }
  }

  await deletePushSubscription(subscription.endpoint).catch(() => undefined)
  await subscription.unsubscribe().catch(() => undefined)

  return {
    supported: true,
    configured,
    permission: Notification.permission,
    subscribed: false,
    endpoint: null,
    error: null,
  }
}

/**
 * Se llama antes de cerrar sesión. No debe impedir que la sesión termine.
 */
export async function releasePushOnSignOut(): Promise<void> {
  try {
    await unsubscribeFromPush()
  } catch {
    // Best-effort: el navegador o la red pueden fallar.
  }
}
