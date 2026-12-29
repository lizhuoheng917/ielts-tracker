import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

const [swSource, indexHtml, manifestRaw] = await Promise.all([
  readFile(new URL('../public/sw.js', import.meta.url), 'utf8'),
  readFile(new URL('../index.html', import.meta.url), 'utf8'),
  readFile(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8'),
])

assert.match(indexHtml, /viewport-fit=cover/, 'Tracker index.html must enable viewport-fit=cover')
assert.match(indexHtml, /apple-mobile-web-app-status-bar-style/, 'Tracker index.html must declare iOS status bar style')
assert.doesNotMatch(indexHtml, /fonts\.googleapis\.com/, 'Tracker index.html must not depend on external Google Fonts')
assert.doesNotMatch(indexHtml, /fonts\.gstatic\.com/, 'Tracker index.html must not depend on external gstatic font hosts')

const manifest = JSON.parse(manifestRaw)
assert.equal(manifest.id, '/')
assert.equal(manifest.scope, '/')
assert.ok(Array.isArray(manifest.shortcuts) && manifest.shortcuts.length >= 2, 'Tracker manifest must include shortcuts')
assert.ok(manifest.shortcuts.some(item => item.url === '/practice'))
assert.ok(manifest.shortcuts.some(item => item.url === '/plans'))

const listeners = new Map()
let cacheReads = 0
let cacheWrites = 0
let networkReads = 0
let skipWaitingCalls = 0
const lifetimePromises = []

const response = new Response('{}', {
  status: 200,
  headers: { 'Content-Type': 'application/json' },
})

const sandbox = {
  URL,
  Response,
  Promise,
  Set,
  fetch: async () => {
    networkReads += 1
    return response.clone()
  },
  caches: {
    keys: async () => [],
    delete: async () => true,
    match: async () => {
      cacheReads += 1
      return undefined
    },
    open: async () => ({
      addAll: async () => {},
      put: async () => {
        cacheWrites += 1
      },
    }),
  },
  self: {
    location: { origin: 'https://tracker.zhuoheng.me' },
    addEventListener: (name, listener) => listeners.set(name, listener),
    skipWaiting: async () => { skipWaitingCalls += 1 },
    clients: { claim: async () => {} },
  },
}

vm.runInNewContext(swSource, sandbox, { filename: 'public/sw.js' })

const fetchListener = listeners.get('fetch')
const installListener = listeners.get('install')
const messageListener = listeners.get('message')
assert.equal(typeof fetchListener, 'function')
assert.equal(typeof installListener, 'function')
assert.equal(typeof messageListener, 'function')

function dispatch(url, mode = 'cors', headers = {}) {
  let responsePromise = null
  fetchListener({
    request: { headers: new Headers(headers), method: 'GET', mode, url },
    respondWith(value) { responsePromise = Promise.resolve(value) },
    waitUntil(value) { lifetimePromises.push(Promise.resolve(value)) },
  })
  return responsePromise
}

assert.equal(dispatch('https://tracker.zhuoheng.me/api/test'), null, '/api must bypass SW')
assert.equal(dispatch('https://tracker.zhuoheng.me/api'), null, '/api root must bypass SW')
assert.equal(dispatch('https://tracker.zhuoheng.me/version.json?t=123456'), null, '/version.json must bypass SW')
assert.match(swSource, /lexi-tracker-shell-v2/)
assert.equal(dispatch('https://other.example.com/data.json'), null, 'cross-origin must bypass SW')
assert.equal(dispatch('https://tracker.zhuoheng.me/private', 'cors', { Authorization: 'Bearer tok' }), null, 'authorized requests must bypass SW')
assert.equal(cacheReads, 0)
assert.equal(cacheWrites, 0)
assert.equal(networkReads, 0)

const staticResponse = dispatch('https://tracker.zhuoheng.me/assets/app.js')
assert.ok(staticResponse, 'same-origin static assets must be handled by SW')
const asset = await staticResponse
await asset.text()
await Promise.all(lifetimePromises)
assert.equal(cacheReads, 1)
assert.equal(networkReads, 1)
assert.equal(cacheWrites, 1)

const installPromises = []
installListener({ waitUntil(value) { installPromises.push(Promise.resolve(value)) } })
await Promise.all(installPromises)
assert.equal(skipWaitingCalls, 0, 'install must not force skipWaiting')
messageListener({ data: { type: 'NOOP' } })
assert.equal(skipWaitingCalls, 0)
messageListener({ data: { type: 'SKIP_WAITING' } })
assert.equal(skipWaitingCalls, 1)

console.log('Tracker PWA & service worker contract passed.')
