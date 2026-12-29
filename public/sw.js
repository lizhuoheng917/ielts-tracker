const CACHE_NAME = 'lexi-tracker-shell-v2'
const APP_SHELL = [
  '/manifest.webmanifest',
  '/favicon.svg?v=20260801',
  '/brand/apple-touch-icon.png',
  '/brand/lexi-tracker-icon-192.png',
  '/brand/lexi-tracker-icon-512.png',
]

async function cacheAppShell() {
  const cache = await caches.open(CACHE_NAME)
  const response = await fetch('/')
  const html = await response.clone().text()
  await cache.put('/', response)
  const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(match => match[1])
  await cache.addAll([...APP_SHELL, ...new Set(assets)])
}

self.addEventListener('install', event => {
  event.waitUntil(cacheAppShell())
})

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    void self.skipWaiting()
  }
})

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', event => {
  const request = event.request
  const url = new URL(request.url)
  if (
    request.method !== 'GET'
    || url.origin !== self.location.origin
    || url.pathname === '/version.json'
    || url.pathname === '/api'
    || url.pathname.startsWith('/api/')
    || request.headers.has('Authorization')
  ) return

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(response => {
          const copy = response.ok ? response.clone() : null
          if (copy) void caches.open(CACHE_NAME).then(cache => cache.put('/', copy))
          return response
        })
        .catch(() => caches.match('/')),
    )
    return
  }

  const refreshed = fetch(request).then(response => {
    const copy = response.ok ? response.clone() : null
    const cacheUpdate = copy
      ? caches.open(CACHE_NAME).then(cache => cache.put(request, copy))
      : Promise.resolve()
    return { response, cacheUpdate }
  })
  event.waitUntil(refreshed.then(result => result.cacheUpdate).catch(() => undefined))
  event.respondWith(caches.match(request).then(async cached => cached || (await refreshed).response))
})
