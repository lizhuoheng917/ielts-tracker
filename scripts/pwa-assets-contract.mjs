export const TRACKER_PWA_PATHS = Object.freeze({
  appleTouchIcon: '/brand/apple-touch-icon.png',
  icon192: '/brand/lexi-tracker-icon-192.png',
  icon512: '/brand/lexi-tracker-icon-512.png',
  manifest: '/manifest.webmanifest',
})

function attributeFromTag(tag, name) {
  const match = tag.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i'))
  return match ? (match[1] ?? match[2]) : null
}

function hasTagWithAttributes(html, tagName, expectedAttributes) {
  const tags = html.match(new RegExp(`<${tagName}\\b[^>]*>`, 'gi')) ?? []
  return tags.some(tag => Object.entries(expectedAttributes).every(
    ([name, value]) => attributeFromTag(tag, name) === value,
  ))
}

export function readPngDimensions(value) {
  const bytes = Buffer.isBuffer(value)
    ? value
    : value instanceof Uint8Array
      ? Buffer.from(value.buffer, value.byteOffset, value.byteLength)
      : null
  if (!bytes || bytes.length < 26) return null
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  if (!signature.every((byte, index) => bytes[index] === byte)) return null
  if (bytes.subarray(12, 16).toString('ascii') !== 'IHDR') return null
  const width = bytes.readUInt32BE(16)
  const height = bytes.readUInt32BE(20)
  if (!width || !height) return null
  return {
    width,
    height,
    bitDepth: bytes[24],
    colorType: bytes[25],
  }
}

export function validateTrackerPwaAssets({ html = '', manifestText = '', pngFiles = {} } = {}) {
  const errors = []
  if (!hasTagWithAttributes(html, 'meta', { name: 'apple-mobile-web-app-capable', content: 'yes' })) {
    errors.push('Tracker HTML is missing apple-mobile-web-app-capable=yes.')
  }
  if (!hasTagWithAttributes(html, 'meta', { name: 'apple-mobile-web-app-title', content: 'Lexi Tracker' })) {
    errors.push('Tracker HTML is missing apple-mobile-web-app-title=Lexi Tracker.')
  }
  if (!hasTagWithAttributes(html, 'link', { rel: 'manifest', href: TRACKER_PWA_PATHS.manifest })) {
    errors.push('Tracker HTML is missing the manifest link.')
  }
  if (!hasTagWithAttributes(html, 'link', {
    rel: 'apple-touch-icon',
    sizes: '180x180',
    href: TRACKER_PWA_PATHS.appleTouchIcon,
  })) {
    errors.push('Tracker HTML is missing the 180x180 apple-touch-icon link.')
  }

  const requiredPngs = [{ path: TRACKER_PWA_PATHS.appleTouchIcon, size: 180 }]
  let manifest = null
  try {
    manifest = JSON.parse(manifestText)
  } catch {
    errors.push('Tracker manifest is not valid JSON.')
  }

  if (manifest) {
    if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
      errors.push('Tracker manifest must be a JSON object.')
    } else {
      if (manifest.name !== 'Lexi Tracker') errors.push('Tracker manifest name must be Lexi Tracker.')
      if (!['Tracker', 'Lexi Tracker'].includes(manifest.short_name)) {
        errors.push('Tracker manifest short_name must be Tracker or Lexi Tracker.')
      }
      if (manifest.display !== 'standalone') errors.push('Tracker manifest display must be standalone.')
      if (String(manifest.theme_color).toLowerCase() !== '#4338ca') {
        errors.push('Tracker manifest theme_color must match the Tracker brand color #4338ca.')
      }
      if (String(manifest.background_color).toLowerCase() !== '#f9fafb') {
        errors.push('Tracker manifest background_color must match the Tracker background color #f9fafb.')
      }

      const icons = Array.isArray(manifest.icons) ? manifest.icons : []
      for (const expected of [
        { path: TRACKER_PWA_PATHS.icon192, size: 192 },
        { path: TRACKER_PWA_PATHS.icon512, size: 512 },
      ]) {
        const size = `${expected.size}x${expected.size}`
        const icon = icons.find(candidate => candidate?.sizes === size)
        if (!icon) {
          errors.push(`Tracker manifest is missing the ${size} icon.`)
          continue
        }
        if (icon.src !== expected.path) {
          errors.push(`Tracker manifest ${size} icon must point to ${expected.path}.`)
        }
        if (icon.type !== 'image/png') {
          errors.push(`Tracker manifest ${size} icon must be image/png.`)
        }
        const purposes = String(icon.purpose ?? '').split(/\s+/).filter(Boolean)
        if (!purposes.includes('maskable')) {
          errors.push(`Tracker manifest ${size} icon must include the maskable purpose.`)
        }
        requiredPngs.push({ path: expected.path, size: expected.size })
      }
    }
  }

  for (const { path, size } of requiredPngs) {
    const bytes = pngFiles[path] ?? pngFiles[path.replace(/^\//, '')]
    if (!bytes) {
      errors.push(`Tracker PWA PNG asset is missing: ${path}`)
      continue
    }
    const dimensions = readPngDimensions(bytes)
    if (!dimensions) {
      errors.push(`Tracker PWA asset is not a valid PNG: ${path}`)
      continue
    }
    if (dimensions.width !== size || dimensions.height !== size) {
      errors.push(`Tracker PWA asset ${path} must be ${size}x${size}, got ${dimensions.width}x${dimensions.height}.`)
    }
    if (dimensions.bitDepth !== 8) {
      errors.push(`Tracker PWA asset ${path} must be 8-bit PNG.`)
    }
  }

  return errors
}