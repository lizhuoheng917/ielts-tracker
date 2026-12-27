import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import {
  readPngDimensions,
  TRACKER_PWA_PATHS,
  validateTrackerPwaAssets,
} from './pwa-assets-contract.mjs'

const sourceHtml = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
const manifestText = readFileSync(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8')
const sourcePngFiles = Object.fromEntries(Object.values(TRACKER_PWA_PATHS)
  .filter(path => path.endsWith('.png'))
  .map(path => [path, readFileSync(new URL(`../public${path}`, import.meta.url))]))

describe('Tracker PWA home-screen assets', () => {
  it('accepts the current head, manifest, and 180/192/512 PNG dimensions', () => {
    expect(validateTrackerPwaAssets({
      html: sourceHtml,
      manifestText,
      pngFiles: sourcePngFiles,
    })).toEqual([])
    expect(readPngDimensions(sourcePngFiles[TRACKER_PWA_PATHS.appleTouchIcon])).toMatchObject({ width: 180, height: 180, bitDepth: 8 })
    expect(readPngDimensions(sourcePngFiles[TRACKER_PWA_PATHS.icon192])).toMatchObject({ width: 192, height: 192, bitDepth: 8 })
    expect(readPngDimensions(sourcePngFiles[TRACKER_PWA_PATHS.icon512])).toMatchObject({ width: 512, height: 512, bitDepth: 8 })
  })

  it('rejects missing iOS home-screen metadata and icon links', () => {
    const htmlWithoutMetadata = sourceHtml
      .replace(/<meta name="apple-mobile-web-app-capable"[^>]*>\s*/, '')
      .replace(/<link rel="apple-touch-icon"[^>]*>\s*/, '')
    expect(validateTrackerPwaAssets({
      html: htmlWithoutMetadata,
      manifestText,
      pngFiles: sourcePngFiles,
    })).toEqual(expect.arrayContaining([
      expect.stringContaining('apple-mobile-web-app-capable'),
      expect.stringContaining('apple-touch-icon'),
    ]))
  })

  it('rejects manifest mismatches and incorrectly sized PNG assets', () => {
    const badManifest = JSON.stringify({
      ...JSON.parse(manifestText),
      name: 'Wrong Name',
      icons: [{ src: TRACKER_PWA_PATHS.icon192, sizes: '192x192', type: 'image/png', purpose: 'any' }],
    })
    const errors = validateTrackerPwaAssets({
      html: sourceHtml,
      manifestText: badManifest,
      pngFiles: {
        ...sourcePngFiles,
        [TRACKER_PWA_PATHS.appleTouchIcon]: sourcePngFiles[TRACKER_PWA_PATHS.icon192],
      },
    })
    expect(errors).toEqual(expect.arrayContaining([
      expect.stringContaining('name must be Lexi Tracker'),
      expect.stringContaining('missing the 512x512 icon'),
      expect.stringContaining('maskable'),
      expect.stringContaining('must be 180x180'),
    ]))
  })
})