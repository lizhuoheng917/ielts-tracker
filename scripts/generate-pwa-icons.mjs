import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)))
const sourcePath = path.join(root, 'public/favicon.svg')
const source = readFileSync(sourcePath, 'utf8')
const svgOpen = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none">'

if (!source.includes(svgOpen)) {
  throw new Error('public/favicon.svg no longer matches the expected Tracker brand icon source.')
}

const targets = [
  { size: 180, output: 'public/brand/apple-touch-icon.png' },
  { size: 192, output: 'public/brand/lexi-tracker-icon-192.png' },
  { size: 512, output: 'public/brand/lexi-tracker-icon-512.png' },
]

const tempDirectory = mkdtempSync(path.join(tmpdir(), 'lexi-tracker-pwa-icons-'))
try {
  for (const target of targets) {
    const svg = source.replace(
      svgOpen,
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="${target.size}" height="${target.size}" fill="none">\n  <rect width="32" height="32" fill="#4338CA"/>`,
    )
    const svgPath = path.join(tempDirectory, `tracker-${target.size}.svg`)
    const outputPath = path.join(root, target.output)
    writeFileSync(svgPath, svg)
    execFileSync('gm', ['convert', svgPath, '-depth', '8', `PNG32:${outputPath}`], {
      stdio: ['ignore', 'pipe', 'inherit'],
    })
    console.log(`Generated ${target.output} (${target.size}x${target.size}) from public/favicon.svg`)
  }
} finally {
  rmSync(tempDirectory, { recursive: true, force: true })
}