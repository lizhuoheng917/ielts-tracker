const DEFAULT_UPSTREAM_BASE = 'https://lexi-tracker-downloads.pages.dev/tracker'
const MANIFEST_FILENAME = 'android-latest.json'
const WEB_MANIFEST_FILENAME = 'web-latest.json'
const ALLOWED_APK_PATTERN = /^lexi-tracker-(?:release|v[0-9]+\.[0-9]+\.[0-9]+(?:-[A-Za-z0-9.]+)?-[0-9]+)\.apk$/
const ALLOWED_WEB_ZIP_PATTERN = /^lexi-tracker-web-[A-Za-z0-9._-]+\.zip$/

export function resolveDownloadAssetName(paramsPath) {
  const segments = Array.isArray(paramsPath)
    ? paramsPath
    : typeof paramsPath === 'string' && paramsPath
      ? paramsPath.split('/')
      : []
  if (segments.length !== 1) return null
  const filename = segments[0]
  if (!filename || filename.includes('..') || filename.includes('\\')) return null
  if (filename === MANIFEST_FILENAME || filename === WEB_MANIFEST_FILENAME) return filename
  if (ALLOWED_APK_PATTERN.test(filename) || ALLOWED_WEB_ZIP_PATTERN.test(filename)) return filename
  return null
}

function notFoundResponse(message = 'Download asset not found') {
  return new Response(JSON.stringify({ error: message }), {
    status: 404,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, max-age=0',
      'Access-Control-Allow-Origin': '*',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

export async function onRequest(context) {
  const { request, params, env } = context
  const method = request.method.toUpperCase()
  if (method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
        'Access-Control-Allow-Headers': 'Accept, Range, If-None-Match',
        'Cache-Control': 'public, max-age=3600',
      },
    })
  }
  if (method !== 'GET' && method !== 'HEAD') {
    return new Response('Method Not Allowed', {
      status: 405,
      headers: { Allow: 'GET, HEAD, OPTIONS' },
    })
  }

  const filename = resolveDownloadAssetName(params?.path)
  if (!filename) {
    return notFoundResponse()
  }

  const upstreamBase = (env?.LEXI_TRACKER_DOWNLOADS_ORIGIN || DEFAULT_UPSTREAM_BASE).replace(/\/+$/, '')
  const upstreamUrl = new URL(`${upstreamBase}/${filename}`)
  const requestUrl = new URL(request.url)
  const isManifest = filename === MANIFEST_FILENAME || filename === WEB_MANIFEST_FILENAME
  const isWebZip = ALLOWED_WEB_ZIP_PATTERN.test(filename)
  if (isManifest && requestUrl.search) {
    upstreamUrl.search = requestUrl.search
  }

  const upstreamHeaders = new Headers()
  for (const headerName of ['Range', 'If-None-Match', 'If-Modified-Since']) {
    const value = request.headers.get(headerName)
    if (value) upstreamHeaders.set(headerName, value)
  }

  let upstream
  try {
    upstream = await fetch(upstreamUrl.toString(), {
      method,
      headers: upstreamHeaders,
      redirect: 'follow',
      cf: isManifest
        ? { cacheTtl: 0, cacheEverything: false }
        : { cacheTtl: 3600, cacheEverything: true },
    })
  } catch {
    return new Response(JSON.stringify({ error: 'Downloads upstream unavailable' }), {
      status: 502,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store, max-age=0',
        'Access-Control-Allow-Origin': '*',
      },
    })
  }

  if (upstream.status !== 200 && upstream.status !== 206 && upstream.status !== 304) {
    return notFoundResponse()
  }

  const upstreamContentType = (upstream.headers.get('Content-Type') || '').toLowerCase()
  // Never pass through an HTML fallback page pretending to be JSON or an APK.
  if (upstreamContentType.includes('text/html')) {
    return notFoundResponse('Download asset is not published yet')
  }

  const headers = new Headers()
  headers.set('Access-Control-Allow-Origin', '*')
  headers.set('X-Content-Type-Options', 'nosniff')

  for (const copyHeader of ['Content-Length', 'Content-Range', 'Accept-Ranges', 'ETag', 'Last-Modified']) {
    const value = upstream.headers.get(copyHeader)
    if (value) headers.set(copyHeader, value)
  }

  if (isManifest) {
    headers.set('Content-Type', 'application/json; charset=utf-8')
    headers.set('Cache-Control', 'no-store, max-age=0')
  } else if (isWebZip) {
    headers.set('Content-Type', 'application/zip')
    headers.set('Content-Disposition', `attachment; filename="${filename}"`)
    headers.set('Cache-Control', 'public, max-age=31536000, immutable')
  } else {
    const isVersioned = filename !== 'lexi-tracker-release.apk'
    headers.set('Content-Type', 'application/vnd.android.package-archive')
    headers.set('Content-Disposition', `attachment; filename="${filename}"`)
    headers.set(
      'Cache-Control',
      isVersioned ? 'public, max-age=31536000, immutable' : 'public, max-age=3600',
    )
  }

  return new Response(method === 'HEAD' ? null : upstream.body, {
    status: upstream.status,
    headers,
  })
}
