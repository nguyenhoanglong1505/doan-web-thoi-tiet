const CACHE = 'weatherly-shell-v2'
const scenes = ['sun', 'partly', 'cloud', 'storm', 'night', 'dawn', 'dusk', 'hot', 'dawn-partly', 'dusk-partly', 'hot-partly']
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE)
    const response = await fetch('/')
    const html = await response.clone().text()
    await cache.put('/', response)
    const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(match => match[1])
    await cache.addAll([...assets, '/weatherly.svg', '/weatherly-192.png', '/weatherly-512.png', '/manifest.webmanifest', ...scenes.flatMap(s => ['/scenes/' + s + '.svg', '/scenes/' + s + '-still.svg'])])
    await self.skipWaiting()
  })())
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('weatherly-shell-') && key !== CACHE) await caches.delete(key)
    await self.clients.claim()
  })())
})
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return
  if (event.request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE)
      try {
        const response = await fetch(event.request)
        if (response.ok) await cache.put('/', response.clone())
        return response
      } catch {
        return await cache.match('/') || Response.error()
      }
    })())
    return
  }
  event.respondWith((async () => {
    const cache = await caches.open(CACHE)
    const cached = await cache.match(event.request)
    if (cached) return cached
    const response = await fetch(event.request)
    if (response.ok && url.pathname.startsWith('/assets/')) await cache.put(event.request, response.clone())
    return response
  })())
})
