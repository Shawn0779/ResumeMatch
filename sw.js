// Only pre-cache public files. Never write responses from a user's requests.
const home = new URL('./', self.registration.scope)
const prefix = 'resumematch-public:' + home.pathname + ':'
const name = prefix + '681d747a713fb042'
const assets = ['./', './manifest.webmanifest', './icon-192.png', './icon-512.png']
  .map(file => new URL(file, home).href)

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const storage = await caches.open(name)
    await storage.addAll(assets.map(url => new Request(url, {
      credentials: 'omit', cache: 'reload', redirect: 'error'
    })))
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter(key => key.startsWith(prefix) && key !== name)
    await Promise.all(old.map(key => caches.delete(key)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== home.origin) return
  const page = request.mode === 'navigate' &&
    (url.pathname === home.pathname || url.pathname === home.pathname + 'index.html')
  if (!page && !assets.slice(1).includes(url.href)) return
  event.respondWith(fetch(request).catch(async error => {
    const response = await (await caches.open(name)).match(page ? home.href : url.href)
    if (!response) throw error
    return response
  }))
})
