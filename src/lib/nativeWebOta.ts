import { registerPlugin } from '@capacitor/core'
import { isNativeApp } from './nativeRuntime'

export const BUILTIN_WEB_OTA_VERSION = '0.2.5-base'

const MANIFEST_ENDPOINTS = [
  'https://tracker.zhuoheng.me/downloads/web-latest.json',
  'https://lexi-tracker-downloads.pages.dev/tracker/web-latest.json',
] as const

const ALLOWED_ZIP_HOSTS = new Set([
  'tracker.zhuoheng.me',
  'lexi-tracker-downloads.pages.dev',
])

const BUNDLE_ID_PATTERN = /^[A-Za-z0-9._-]{1,64}$/
const SHA256_PATTERN = /^[a-f0-9]{64}$/i
const AUTO_CHECK_DELAY_MS = 5000
const AUTO_CHECK_THROTTLE_MS = 30 * 60 * 1000
const MANIFEST_TIMEOUT_MS = 8000

export type WebOtaManifest = {
  bundleVersion: string
  minNativeVersionCode: number
  zipUrl: string
  sha256: string
  sizeBytes?: number
  urgent: boolean
  releaseNotes: string[]
  publishedAt?: string
}

export type NativeWebOtaPluginState = {
  activeBundleId: string
  pendingBundleId: string
  nativeVersionCode: number
  nativeVersionName: string
  failedBundleIds: string[]
  networkConnected?: boolean
  networkType?: string
  networkMetered?: boolean
}

export type WebOtaStatus = 'idle' | 'checking' | 'downloading' | 'staged' | 'up-to-date' | 'error'

export type WebOtaState = {
  status: WebOtaStatus
  activeBundleId: string
  pendingBundleId: string
  urgent: boolean
  releaseNotes: string[]
  dismissed: boolean
}

type WebBundleUpdaterInterface = {
  getState(): Promise<NativeWebOtaPluginState>
  notifyAppReady(): Promise<{ confirmed: boolean }>
  downloadAndStage(options: { bundleId: string; url: string; sha256: string }): Promise<{ staged: boolean; bundleId: string; reason?: string }>
  applyPendingNow(): Promise<{ applied: boolean; bundleId: string }>
}

const WebBundleUpdater = registerPlugin<WebBundleUpdaterInterface>('WebBundleUpdater')

let state: WebOtaState = {
  status: 'idle',
  activeBundleId: '',
  pendingBundleId: '',
  urgent: false,
  releaseNotes: [],
  dismissed: false,
}

let lastCheckedAt = 0
let checkInFlight: Promise<void> | null = null
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

function updateState(patch: Partial<WebOtaState>): void {
  state = { ...state, ...patch }
  emit()
}

export function getWebOtaState(): WebOtaState {
  return state
}

export function subscribeWebOtaState(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function dismissWebOtaBanner(): void {
  updateState({ dismissed: true })
}

function isAllowedZipUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string' || !raw.trim()) return false
  try {
    const parsed = new URL(raw.trim())
    if (parsed.protocol !== 'https:') return false
    return ALLOWED_ZIP_HOSTS.has(parsed.hostname.toLowerCase())
  } catch {
    return false
  }
}

/** Pure validation & eligibility helper (exported for unit tests). */
export function evaluateWebOtaManifest(
  nativeState: NativeWebOtaPluginState,
  rawManifest: unknown,
  builtInBundleVersion: string = BUILTIN_WEB_OTA_VERSION,
): { shouldDownload: boolean; manifest: WebOtaManifest | null } {
  if (!rawManifest || typeof rawManifest !== 'object') {
    return { shouldDownload: false, manifest: null }
  }
  const record = rawManifest as Record<string, unknown>
  const bundleVersion = typeof record.bundleVersion === 'string' ? record.bundleVersion.trim() : ''
  const minNativeVersionCode = typeof record.minNativeVersionCode === 'number'
    && Number.isInteger(record.minNativeVersionCode)
    && record.minNativeVersionCode > 0
    ? record.minNativeVersionCode
    : null
  const zipUrl = isAllowedZipUrl(record.zipUrl) ? record.zipUrl.trim() : null
  const rawSha = typeof record.sha256 === 'string' ? record.sha256.trim().toLowerCase() : ''
  const sha256 = SHA256_PATTERN.test(rawSha) ? rawSha : null

  if (!BUNDLE_ID_PATTERN.test(bundleVersion) || !minNativeVersionCode || !zipUrl || !sha256) {
    return { shouldDownload: false, manifest: null }
  }

  const sizeBytes = typeof record.sizeBytes === 'number' && Number.isFinite(record.sizeBytes) && record.sizeBytes > 0
    ? Math.floor(record.sizeBytes)
    : undefined
  const releaseNotes = Array.isArray(record.releaseNotes)
    ? record.releaseNotes
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .map((item) => item.trim())
      .slice(0, 10)
    : []
  const publishedAt = typeof record.publishedAt === 'string' && record.publishedAt.trim()
    ? record.publishedAt.trim()
    : undefined

  const manifest: WebOtaManifest = {
    bundleVersion,
    minNativeVersionCode,
    zipUrl,
    sha256,
    ...(sizeBytes ? { sizeBytes } : {}),
    urgent: record.urgent === true,
    releaseNotes,
    ...(publishedAt ? { publishedAt } : {}),
  }

  if (nativeState.nativeVersionCode < minNativeVersionCode) {
    return { shouldDownload: false, manifest }
  }
  if (nativeState.failedBundleIds.includes(bundleVersion)) {
    return { shouldDownload: false, manifest }
  }
  const currentVersion = nativeState.activeBundleId || builtInBundleVersion
  if (bundleVersion === currentVersion || bundleVersion === nativeState.pendingBundleId) {
    return { shouldDownload: false, manifest }
  }
  return { shouldDownload: true, manifest }
}

async function fetchManifest(): Promise<unknown> {
  let lastError: unknown = null
  const cacheBust = `t=${Date.now()}`
  for (const endpoint of MANIFEST_ENDPOINTS) {
    const controller = typeof AbortController === 'function' ? new AbortController() : null
    const timer = controller ? setTimeout(() => controller.abort(), MANIFEST_TIMEOUT_MS) : null
    try {
      const separator = endpoint.includes('?') ? '&' : '?'
      const response = await fetch(`${endpoint}${separator}${cacheBust}`, {
        cache: 'no-store',
        headers: { Accept: 'application/json' },
        ...(controller ? { signal: controller.signal } : {}),
      })
      if (!response.ok) {
        lastError = new Error(`HTTP ${response.status}`)
        continue
      }
      const contentType = (response.headers.get('content-type') || '').toLowerCase()
      if (!contentType.includes('application/json') && !contentType.includes('+json')) {
        lastError = new Error(`Unexpected content-type: ${contentType || 'unknown'}`)
        continue
      }
      return await response.json()
    } catch (error) {
      lastError = error
    } finally {
      if (timer !== null) clearTimeout(timer)
    }
  }
  throw lastError ?? new Error('无法连接热更新服务器')
}

export async function checkForWebOtaUpdate(
  builtInBundleVersion: string = BUILTIN_WEB_OTA_VERSION,
  options?: { force?: boolean },
): Promise<void> {
  if (!isNativeApp()) return
  if (typeof navigator !== 'undefined' && !navigator.onLine) return
  const force = Boolean(options?.force)
  if (!force && lastCheckedAt > 0 && Date.now() - lastCheckedAt < AUTO_CHECK_THROTTLE_MS) return
  if (checkInFlight) return checkInFlight

  const task = (async () => {
    updateState({ status: 'checking' })
    try {
      const nativeState = await WebBundleUpdater.getState()
      updateState({
        activeBundleId: nativeState.activeBundleId,
        pendingBundleId: nativeState.pendingBundleId,
      })
      if (nativeState.networkConnected === false) {
        updateState({ status: 'idle' })
        return
      }
      const rawManifest = await fetchManifest()
      lastCheckedAt = Date.now()
      const result = evaluateWebOtaManifest(nativeState, rawManifest, builtInBundleVersion)
      if (!result.manifest) {
        updateState({ status: 'up-to-date' })
        return
      }
      if (!result.shouldDownload) {
        if (nativeState.pendingBundleId && nativeState.pendingBundleId === result.manifest.bundleVersion) {
          updateState({
            status: 'staged',
            pendingBundleId: result.manifest.bundleVersion,
            urgent: result.manifest.urgent,
            releaseNotes: result.manifest.releaseNotes,
          })
        } else {
          updateState({ status: 'up-to-date' })
        }
        return
      }

      updateState({ status: 'downloading' })
      const staged = await WebBundleUpdater.downloadAndStage({
        bundleId: result.manifest.bundleVersion,
        url: result.manifest.zipUrl,
        sha256: result.manifest.sha256,
      })
      if (staged.staged) {
        updateState({
          status: 'staged',
          pendingBundleId: staged.bundleId,
          urgent: result.manifest.urgent,
          releaseNotes: result.manifest.releaseNotes,
          dismissed: false,
        })
      } else {
        updateState({ status: 'up-to-date' })
      }
    } catch {
      updateState({ status: 'error' })
    }
  })()

  checkInFlight = task
  void task.finally(() => {
    if (checkInFlight === task) checkInFlight = null
  })
  return task
}

export async function applyPendingWebOtaNow(): Promise<void> {
  if (!isNativeApp()) return
  try {
    await WebBundleUpdater.applyPendingNow()
  } catch {
    // Non-blocking: falls back to applying on next cold start.
  }
}

export function initNativeWebOtaListener(
  builtInBundleVersion: string = BUILTIN_WEB_OTA_VERSION,
): () => void {
  if (!isNativeApp() || typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {}
  }

  let disposed = false

  // Confirm healthy boot immediately so the native rollback watchdog is cancelled.
  void WebBundleUpdater.notifyAppReady().catch(() => undefined)

  const timer = window.setTimeout(() => {
    if (!disposed) {
      void checkForWebOtaUpdate(builtInBundleVersion)
    }
  }, AUTO_CHECK_DELAY_MS)

  const onVisibilityChange = () => {
    if (!disposed && document.visibilityState === 'visible') {
      void checkForWebOtaUpdate(builtInBundleVersion)
    }
  }
  document.addEventListener('visibilitychange', onVisibilityChange)

  return () => {
    disposed = true
    window.clearTimeout(timer)
    document.removeEventListener('visibilitychange', onVisibilityChange)
  }
}
