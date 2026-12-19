/// <reference lib="webworker" />

import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
} from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<unknown>
}

const DEV = import.meta.env.DEV
const SHELL_CACHE = 'nortia-shell-v2'
const SHELL_URLS = ['/', '/index.html', '/favicon.svg']
const MAX_SHELL_URLS = 400

function isSameOrigin(url: URL): boolean {
  return url.origin === self.location.origin
}

function isPrivateApi(pathname: string): boolean {
  return (
    pathname.startsWith('/valhalla') ||
    pathname.startsWith('/sb/') ||
    pathname.startsWith('/rest/') ||
    pathname.startsWith('/auth/') ||
    pathname.startsWith('/storage/') ||
    pathname.startsWith('/realtime') ||
    pathname.startsWith('/functions/')
  )
}

function isPiper(pathname: string): boolean {
  return pathname.startsWith('/piper/')
}

async function cacheUrls(urls: string[]): Promise<void> {
  if (!DEV) return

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
      (url): url is URL =>
        Boolean(
          url &&
            isSameOrigin(url) &&
            !isPiper(url.pathname) &&
            !isPrivateApi(url.pathname),
        ),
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

if (!DEV) {
  precacheAndRoute(self.__WB_MANIFEST as never)
  cleanupOutdatedCaches()
  registerRoute(
    new NavigationRoute(createHandlerBoundToURL('/index.html'), {
      denylist: [
        /^\/sb(\/|\?|$)/,
        /^\/verify\?/,
        /^\/rest\//,
        /^\/auth\//,
        /^\/storage\//,
        /^\/realtime/,
        /^\/functions\//,
        /^\/valhalla/,
      ],
    }),
  )
}

self.addEventListener('install', (event) => {
  if (DEV) {
    event.waitUntil(
      (async () => {
        await cacheUrls(SHELL_URLS)
        await self.skipWaiting()
      })(),
    )
  } else {
    event.waitUntil(self.skipWaiting())
  }
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      if (DEV) {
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
  if (!DEV) return
  if (event.data?.type !== 'cache-shell') return
  const urls = Array.isArray(event.data.urls) ? event.data.urls : []
  event.waitUntil(cacheUrls(urls))
})

self.addEventListener('fetch', (event) => {
  if (!DEV) return
  const request = event.request
  if (request.method !== 'GET') return

  let url: URL
  try {
    url = new URL(request.url)
  } catch {
    return
  }

  if (
    !isSameOrigin(url) ||
    isPiper(url.pathname) ||
    isPrivateApi(url.pathname)
  ) {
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

type PushPayload = {
  title?: unknown
  body?: unknown
  action_url?: unknown
  url?: unknown
  tag?: unknown
  notificationId?: unknown
}

type PushEventLike = Event & {
  data?: {
    json: () => unknown
    text: () => string
  }
}

self.addEventListener('push', (event) => {
  const pushEvent = event as PushEventLike
  let payload: PushPayload = {}

  try {
    payload = (pushEvent.data?.json() ?? {}) as PushPayload
  } catch {
    payload = { body: pushEvent.data?.text() ?? '' }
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
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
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

  let target: URL
  try {
    target = new URL(
      event.notification.data?.url || '/map',
      self.location.origin,
    )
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
            // Algunos navegadores no dejan enfocar sin un gesto real.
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
