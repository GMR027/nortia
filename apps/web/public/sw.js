// Service worker mínimo de Nortia.
// Guarda el shell de la app para poder recargar sin internet. Las teselas del
// mapa viven en Cache API y se leen con el protocolo nortia://, no aquí.
const SHELL_VERSION = 'v1'
const SHELL_CACHE = `nortia-shell-${SHELL_VERSION}`
const SHELL_URLS = ['/', '/index.html', '/favicon.svg']
const MAX_SHELL_URLS = 400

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
      const keys = await caches.keys()
      await Promise.all(
        keys
          .filter(
            (key) =>
              key.startsWith('nortia-shell-') && key !== SHELL_CACHE,
          )
          .map((key) => caches.delete(key)),
      )
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('message', (event) => {
  if (event.data?.type !== 'cache-shell') return
  const urls = Array.isArray(event.data.urls) ? event.data.urls : []
  event.waitUntil(cacheUrls(urls))
})

self.addEventListener('fetch', (event) => {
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
