import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'

import { validateProductionBundleText } from './production-bundle-contract.mjs'
import { TRACKER_PWA_PATHS, validateTrackerPwaAssets } from './pwa-assets-contract.mjs'

const distDirectory = path.resolve(process.cwd(), 'dist')
const textExtensions = new Set(['.css', '.html', '.js', '.json', '.map', '.svg', '.txt', '.webmanifest', '.xml'])

async function readOptionalFile(filePath) {
  try {
    return await readFile(filePath)
  } catch (error) {
    if (error?.code === 'ENOENT') return null
    throw error
  }
}

async function collectText(directory) {
  const chunks = []
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name)
    if (entry.isDirectory()) chunks.push(await collectText(target))
    else if (entry.isFile() && textExtensions.has(path.extname(entry.name))) {
      chunks.push(await readFile(target, 'utf8'))
    }
  }
  return chunks.join('\n')
}

try {
  const distHtml = await readOptionalFile(path.join(distDirectory, 'index.html'))
  const manifestText = await readOptionalFile(path.join(distDirectory, 'manifest.webmanifest'))
  const pngFiles = {}
  for (const pwaPath of Object.values(TRACKER_PWA_PATHS).filter(item => item.endsWith('.png'))) {
    const bytes = await readOptionalFile(path.join(distDirectory, pwaPath.replace(/^\//, '')))
    if (bytes) pngFiles[pwaPath] = bytes
  }
  const errors = [
    ...validateProductionBundleText(await collectText(distDirectory)),
    ...validateTrackerPwaAssets({
      html: distHtml?.toString('utf8') ?? '',
      manifestText: manifestText?.toString('utf8') ?? '',
      pngFiles,
    }),
  ]
  if (errors.length > 0) {
    console.error('Production bundle check failed:')
    for (const error of errors) console.error(`- ${error}`)
    process.exitCode = 1
  } else {
    console.log('Production bundle contains the reviewed Lexi connection and no staging URL/secret-shaped token; PWA head, manifest and icons are valid.')
  }
} catch (error) {
  console.error(`Production bundle check failed: ${error.message}`)
  process.exitCode = 1
}
