import { registerSW } from 'virtual:pwa-register'
import { isNativeAndroidShell } from '../../lib/environment'

let registrationPromise: Promise<ServiceWorkerRegistration | null> | null =
  null

function supported(): boolean {
  return (
    typeof navigator !== 'undefined' && 'serviceWorker' in navigator
  )
}

function shellUrls(): string[] {
  const resources = performance
    .getEntriesByType('resource')
    .map((entry) => entry.name)

  return [
    ...resources,
    window.location.href,
    '/',
    '/index.html',
    '/favicon.svg',
  ]
}

async function sendShellUrls(
  registration: ServiceWorkerRegistration | null,
): Promise<void> {
  if (!registration || !import.meta.env.DEV) return

  await navigator.serviceWorker.ready
  const target =
    registration.active ?? navigator.serviceWorker.controller
  target?.postMessage({
    type: 'cache-shell',
    urls: shellUrls(),
  })
}

/**
 * Registra el service worker de la PWA. En producción se hace en cuanto carga
 * la app; en desarrollo solo si la URL lleva ?sw=1, para no interferir con HMR.
 */
export function ensureServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  // En el APK los archivos viven dentro de la app; no queremos un service
  // worker que pueda conservar una versión anterior tras actualizar el APK.
  if (isNativeAndroidShell()) return Promise.resolve(null)
  if (!supported()) return Promise.resolve(null)

  if (!registrationPromise) {
    registrationPromise = new Promise((resolve) => {
      registerSW({
        immediate: true,
        onRegisteredSW(_url, registration) {
          resolve(registration ?? null)
        },
        onRegisterError() {
          resolve(null)
        },
      })
    })
  }

  return registrationPromise
}

export function registerOfflineServiceWorker(): void {
  if (isNativeAndroidShell()) return
  if (
    typeof navigator === 'undefined' ||
    !('serviceWorker' in navigator) ||
    typeof window === 'undefined'
  ) {
    return
  }

  const enabled =
    import.meta.env.PROD ||
    new URLSearchParams(window.location.search).has('sw')

  if (!enabled) return

  const start = () => {
    void (async () => {
      try {
        const registration = await ensureServiceWorker()
        await sendShellUrls(registration)

        if (import.meta.env.DEV && registration) {
          const send = () => {
            void sendShellUrls(registration)
          }
          navigator.serviceWorker.addEventListener('controllerchange', send)
        }
      } catch {
        // Sin service worker el mapa sigue funcionando con la app abierta.
      }
    })()
  }

  if (document.readyState === 'complete') {
    start()
  } else {
    window.addEventListener('load', start, { once: true })
  }
}
