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

/**
 * El shell solo se registra en producción. En desarrollo se activa con
 * `?sw=1` para la prueba E2E de recarga sin internet.
 */
export function registerOfflineServiceWorker(): void {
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

  window.addEventListener('load', () => {
    void (async () => {
      try {
        const registration = await navigator.serviceWorker.register(
          import.meta.env.PROD ? '/sw.js' : '/sw.js?cache=1',
        )
        await navigator.serviceWorker.ready

        const send = () => {
          const target =
            registration.active ?? navigator.serviceWorker.controller
          target?.postMessage({
            type: 'cache-shell',
            urls: shellUrls(),
          })
        }

        send()
        window.addEventListener('load', send)
        navigator.serviceWorker.addEventListener('controllerchange', send)
      } catch {
        // Sin service worker el mapa sigue funcionando con la app abierta.
      }
    })()
  })
}
