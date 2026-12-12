// Service worker mínimo de Nortia.
// Guarda el shell de la app para poder recargar sin internet. Las teselas del
// mapa viven en Cache API y se leen con el protocolo nortia://, no aquí.
const SHELL_VERSION = 'v1'
const SHELL_CACHE = `nortia-shell-${SHELL_VERSION}`
const SHELL_URLS = ['/', '/index.html', '/favicon.svg']
const MAX_SHELL_URLS = 400
// El mismo service worker sirve para dos cosas: guardar el shell (cache=1) y
// recibir push (cache=0). El modo push no intercepta la red ni cachea Vite.
const CACHE_ENABLED =
  new URL(self.location.href).searchParams.get('cache') !== '0'

function isSameOrigin(url) {
  return url.origin === self.location.origin
}

function isPrivateApi(pathname) {
  return (
    pathname.startsWith('/valhalla') ||
    pathname.startsWith('/rest/') ||
    pathname.startsWith('/auth/') ||
    pathname.startsWith('/storage/') ||
    pathname.startsWith('/realtime') ||
    pathname.startsWith('/functions/')
  )
}

function isPiper(pathname) {
  return pathname.startsWith('/piper/')
}

async function cacheUrls(urls) {
  if (!CACHE_ENABLED) return

  const cache = await caches.open(SHELL_CACHE)
  const unique = [...new Set(urls)]
    .filter((value) => typeof value === 'string')
    .map((value) => {
      try {
        return new URL(value, self.location.origin)
      } catch {
        return null
      }
    })
    .filter(
      (url) =>
        url &&
        isSameOrigin(url) &&
        !isPiper(url.pathname) &&
        !isPrivateApi(url.pathname),
    )
    .slice(0, MAX_SHELL_URLS)

  await Promise.allSettled(
    unique.map(async (url) => {
      try {
        const response = await fetch(url.href, { cache: 'reload' })
        if (response.ok) await cache.put(url.href, response)
      } catch {
        // Un recurso que no se pudo guardar no debe romper el resto.
      }
    }),
  )
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      await cacheUrls(SHELL_URLS)
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      if (CACHE_ENABLED) {
        const keys = await caches.keys()
        await Promise.all(
          keys
            .filter(
              (key) =>
                key.startsWith('nortia-shell-') && key !== SHELL_CACHE,
            )
            .map((key) => caches.delete(key)),
        )
      }
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('message', (event) => {
  if (!CACHE_ENABLED) return
  if (event.data?.type !== 'cache-shell') return
  const urls = Array.isArray(event.data.urls) ? event.data.urls : []
  event.waitUntil(cacheUrls(urls))
})

self.addEventListener('fetch', (event) => {
  if (!CACHE_ENABLED) return
  const request = event.request
  if (request.method !== 'GET') return

  let url
  try {
    url = new URL(request.url)
  } catch {
    return
  }

  if (!isSameOrigin(url) || isPiper(url.pathname) || isPrivateApi(url.pathname)) {
    return
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(SHELL_CACHE)
        try {
          const response = await fetch(request)
          if (response.ok) {
            await cache.put(request, response.clone())
          }
          return response
        } catch {
          return (
            (await cache.match(request, { ignoreVary: true })) ||
            (await cache.match('/', { ignoreVary: true })) ||
            (await cache.match('/index.html', { ignoreVary: true })) ||
            Response.error()
          )
        }
      })(),
    )
    return
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(SHELL_CACHE)
      const cached = await cache.match(request, { ignoreVary: true })
      if (cached) return cached

      try {
        const response = await fetch(request)
        if (response.ok) {
          await cache.put(request, response.clone())
        }
        return response
      } catch {
        return Response.error()
      }
    })(),
  )
})

// ─────────────────────────────────────────────────────────────
// Notificaciones push
// ─────────────────────────────────────────────────────────────

self.addEventListener('push', (event) => {
  let payload = {}

  try {
    payload = event.data?.json() ?? {}
  } catch {
    payload = { body: event.data?.text() ?? '' }
  }

  const title = typeof payload.title === 'string' ? payload.title : 'Nortia'
  const actionUrl =
    typeof payload.action_url === 'string'
      ? payload.action_url
      : typeof payload.url === 'string'
        ? payload.url
        : '/map'
  const options = {
    body: typeof payload.body === 'string' ? payload.body : '',
    icon: '/favicon.svg',
    badge: '/favicon.svg',
    tag: typeof payload.tag === 'string' ? payload.tag : 'nortia',
    data: {
      url: actionUrl,
      notificationId: payload.notificationId ?? null,
    },
  }

  event.waitUntil(self.registration.showNotification(title, options))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()

  let target
  try {
    target = new URL(event.notification.data?.url || '/map', self.location.origin)
  } catch {
    target = new URL('/map', self.location.origin)
  }

  if (target.origin !== self.location.origin) {
    target = new URL('/map', self.location.origin)
  }

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      })

      for (const client of windows) {
        if (client.url.startsWith(self.location.origin)) {
          try {
            if ('focus' in client) await client.focus()
          } catch {
            // Algunos navegadores no dejan enfocar sin un gesto real; la
            // navegación a la ruta sigue siendo lo importante.
          }
          if ('navigate' in client) {
            await client.navigate(target.href)
          }
          return
        }
      }

      await self.clients.openWindow(target.href)
    })(),
  )
})
