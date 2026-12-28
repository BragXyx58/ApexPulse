const SHELL = 'apexpulse-shell-v1'
const ASSETS = 'apexpulse-assets-v1'
const FONTS = 'apexpulse-fonts-v1'
const PRECACHE = ['/index.html', '/favicon.svg', '/manifest.webmanifest', '/icons/icon-192.png']
const PASS = /^\/(api|admin|static)\//
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  const keep = [SHELL, ASSETS, FONTS]
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => !keep.includes(key)).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

async function page(request) {
  try {
    const response = await fetch(request)
    if (response.ok) {
      const cache = await caches.open(SHELL)
      await cache.put('/index.html', response.clone())
    }
    return response
  } catch {
    return (await caches.match('/index.html')) ?? Response.error()
  }
}

async function stored(request, name) {
  const cached = await caches.match(request)
  if (cached) {
    return cached
  }
  const response = await fetch(request)
  if (response.ok || response.type === 'opaque') {
    const cache = await caches.open(name)
    await cache.put(request, response.clone())
  }
  return response
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') {
    return
  }
  const url = new URL(request.url)
  if (url.origin === self.location.origin) {
    if (PASS.test(url.pathname)) {
      return
    }
    if (request.mode === 'navigate') {
      event.respondWith(page(request))
    } else if (url.pathname.startsWith('/assets/')) {
      event.respondWith(stored(request, ASSETS))
    }
  } else if (FONT_HOSTS.includes(url.hostname)) {
    event.respondWith(stored(request, FONTS))
  }
})

self.addEventListener('push', (event) => {
  const data = event.data ? event.data.json() : {}
  event.waitUntil(
    self.registration.showNotification(data.title ?? 'ApexPulse', {
      body: data.body,
      tag: data.tag,
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-96.png',
      data: { url: data.url ?? '/' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL(event.notification.data?.url ?? '/', self.location.origin).href
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows.find((client) => client.url.startsWith(self.location.origin))
      if (open) {
        return open.focus().then((client) => client.navigate(url))
      }
      return self.clients.openWindow(url)
    }),
  )
})
