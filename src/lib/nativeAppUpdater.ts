import { registerPlugin } from '@capacitor/core'
import { isNativeApp, openExternalUrl } from './nativeRuntime'

const MANIFEST_ENDPOINTS = [
  'https://tracker.zhuoheng.me/downloads/android-latest.json',
  'https://lexi-tracker-downloads.pages.dev/tracker/android-latest.json',
] as const

const ALLOWED_APK_HOSTS = new Set([
  'tracker.zhuoheng.me',
  'lexi-tracker-downloads.pages.dev',
])

const SHA256_PATTERN = /^[a-f0-9]{64}$/i
const AUTO_CHECK_DELAY_MS = 3000
const AUTO_CHECK_THROTTLE_MS = 30 * 60 * 1000
const MANIFEST_TIMEOUT_MS = 8000

export type AndroidUpdateManifest = {
  versionCode: number
  versionName: string
  apkUrl: string
  sha256?: string
  sizeBytes?: number
  releaseNotes: string[]
  publishedAt?: string
  forceUpdate?: boolean
  minSupportedVersionCode?: number
}

export type NativeAppVersion = {
  versionCode: number
  versionName: string
}

export type NativeUpdateStatus =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'available'
  | 'downloading'
  | 'permission-required'
  | 'installing'
  | 'error'

export type NativeUpdateState = {
  status: NativeUpdateStatus
  currentVersion: NativeAppVersion | null
  latest: AndroidUpdateManifest | null
  forceUpdate: boolean
  progress: number
  downloadedBytes: number
  totalBytes: number
  error: string
  dismissed: boolean
}

type AppUpdaterPluginInterface = {
  getAppVersion(): Promise<{ versionCode: number; versionName: string }>
  canInstallPackages(): Promise<{ allowed: boolean }>
  openInstallPermissionSettings(): Promise<{ opened: boolean }>
  downloadAndInstall(options: { url: string; sha256?: string }): Promise<{ status: 'permission-required' | 'installer-opened' }>
  installCachedApk(options: { sha256?: string }): Promise<{ status: 'permission-required' | 'installer-opened' }>
  addListener(
    eventName: 'downloadProgress',
    listenerFunc: (event: { progress: number; downloadedBytes: number; totalBytes: number }) => void,
  ): Promise<{ remove: () => Promise<void> }>
}

const AppUpdater = registerPlugin<AppUpdaterPluginInterface>('AppUpdater')

let state: NativeUpdateState = {
  status: 'idle',
  currentVersion: null,
  latest: null,
  forceUpdate: false,
  progress: 0,
  downloadedBytes: 0,
  totalBytes: 0,
  error: '',
  dismissed: false,
}

let lastCheckedAt = 0
let checkInFlight: Promise<'available' | 'up-to-date' | 'unavailable' | 'error'> | null = null
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

function updateState(patch: Partial<NativeUpdateState>): void {
  state = { ...state, ...patch }
  emit()
}

export function getNativeUpdateState(): NativeUpdateState {
  return state
}

export function subscribeNativeUpdateState(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function formatApkSize(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return ''
  const mb = bytes / (1024 * 1024)
  if (mb >= 1) return `${mb.toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

function isAllowedApkUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string' || !raw.trim()) return false
  try {
    const parsed = new URL(raw.trim())
    if (parsed.protocol !== 'https:') return false
    return ALLOWED_APK_HOSTS.has(parsed.hostname.toLowerCase())
  } catch {
    return false
  }
}

/** Pure validation and comparison helper (exported for unit tests). */
export function evaluateNativeUpdate(
  current: NativeAppVersion,
  rawManifest: unknown,
): { hasUpdate: boolean; forceUpdate: boolean; manifest: AndroidUpdateManifest | null } {
  if (!rawManifest || typeof rawManifest !== 'object') {
    return { hasUpdate: false, forceUpdate: false, manifest: null }
  }
  const record = rawManifest as Record<string, unknown>
  const versionCode = typeof record.versionCode === 'number' && Number.isInteger(record.versionCode) && record.versionCode > 0
    ? record.versionCode
    : null
  const versionName = typeof record.versionName === 'string' && record.versionName.trim()
    ? record.versionName.trim()
    : null
  const apkUrl = isAllowedApkUrl(record.apkUrl) ? record.apkUrl.trim() : null

  if (!versionCode || !versionName || !apkUrl) {
    return { hasUpdate: false, forceUpdate: false, manifest: null }
  }

  const rawSha = typeof record.sha256 === 'string' ? record.sha256.trim().toLowerCase() : ''
  const sha256 = rawSha && SHA256_PATTERN.test(rawSha) ? rawSha : undefined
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
  const minSupportedVersionCode = typeof record.minSupportedVersionCode === 'number'
    && Number.isInteger(record.minSupportedVersionCode)
    && record.minSupportedVersionCode > 0
    ? record.minSupportedVersionCode
    : undefined
  const manifestForceFlag = record.forceUpdate === true

  const hasUpdate = versionCode > current.versionCode
  const forceUpdate = hasUpdate && (
    manifestForceFlag || (minSupportedVersionCode !== undefined && current.versionCode < minSupportedVersionCode)
  )

  const manifest: AndroidUpdateManifest = {
    versionCode,
    versionName,
    apkUrl,
    ...(sha256 ? { sha256 } : {}),
    ...(sizeBytes ? { sizeBytes } : {}),
    releaseNotes,
    ...(publishedAt ? { publishedAt } : {}),
    ...(manifestForceFlag ? { forceUpdate: true } : {}),
    ...(minSupportedVersionCode !== undefined ? { minSupportedVersionCode } : {}),
  }

  return {
    hasUpdate,
    forceUpdate,
    manifest,
  }
}

async function ensureCurrentVersion(): Promise<NativeAppVersion | null> {
  if (!isNativeApp()) return null
  if (state.currentVersion) return state.currentVersion
  try {
    const version = await AppUpdater.getAppVersion()
    if (typeof version?.versionCode === 'number' && typeof version?.versionName === 'string') {
      const normalized = { versionCode: version.versionCode, versionName: version.versionName }
      updateState({ currentVersion: normalized })
      return normalized
    }
  } catch {
    // Ignore version lookup failures on unsupported WebView shells.
  }
  return null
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
  throw lastError ?? new Error('无法连接更新服务器')
}

export async function checkForNativeUpdate(options?: { force?: boolean }): Promise<'available' | 'up-to-date' | 'unavailable' | 'error'> {
  if (!isNativeApp()) return 'unavailable'
  if (typeof navigator !== 'undefined' && !navigator.onLine) return 'error'
  const force = Boolean(options?.force)
  if (state.status === 'downloading' || state.status === 'installing') {
    if (force && state.dismissed) updateState({ dismissed: false })
    return 'available'
  }
  if (force && state.status === 'available' && state.latest) {
    updateState({ dismissed: false, error: '' })
    return 'available'
  }
  if (!force && lastCheckedAt > 0 && Date.now() - lastCheckedAt < AUTO_CHECK_THROTTLE_MS) {
    return state.latest ? 'available' : 'up-to-date'
  }
  if (checkInFlight) return checkInFlight

  const task = (async (): Promise<'available' | 'up-to-date' | 'unavailable' | 'error'> => {
    const current = await ensureCurrentVersion()
    if (!current) return 'unavailable'
    if (force) {
      updateState({ status: 'checking', error: '' })
    }
    try {
      const rawManifest = await fetchManifest()
      lastCheckedAt = Date.now()
      const result = evaluateNativeUpdate(current, rawManifest)
      if (!result.manifest) {
        updateState({ status: 'up-to-date', latest: null, forceUpdate: false, error: '' })
        return 'error'
      }
      if (result.hasUpdate) {
        updateState({
          status: 'available',
          latest: result.manifest,
          forceUpdate: result.forceUpdate,
          progress: 0,
          downloadedBytes: 0,
          totalBytes: result.manifest.sizeBytes || 0,
          error: '',
          dismissed: result.forceUpdate ? false : (force ? false : state.dismissed),
        })
        return 'available'
      }
      updateState({
        status: 'up-to-date',
        latest: null,
        forceUpdate: false,
        error: '',
      })
      return 'up-to-date'
    } catch {
      if (force) {
        updateState({ status: 'idle', error: '' })
      }
      return 'error'
    }
  })()

  checkInFlight = task
  void task.finally(() => {
    if (checkInFlight === task) checkInFlight = null
  })
  return task
}

export async function startNativeUpdateDownload(): Promise<void> {
  if (!isNativeApp() || !state.latest) return
  if (state.status === 'downloading') return
  const target = state.latest
  updateState({
    status: 'downloading',
    progress: 0,
    downloadedBytes: 0,
    totalBytes: target.sizeBytes || 0,
    error: '',
    dismissed: false,
  })
  try {
    const result = await AppUpdater.downloadAndInstall({
      url: target.apkUrl,
      ...(target.sha256 ? { sha256: target.sha256 } : {}),
    })
    if (result?.status === 'permission-required') {
      updateState({ status: 'permission-required', progress: 100, error: '' })
      return
    }
    updateState({ status: 'installing', progress: 100, error: '' })
  } catch (reason) {
    const message = reason instanceof Error ? reason.message : '下载更新包失败，请重试'
    updateState({ status: 'error', error: message })
  }
}

export async function openNativeInstallPermission(): Promise<void> {
  if (!isNativeApp()) return
  try {
    await AppUpdater.openInstallPermissionSettings()
  } catch {
    updateState({ status: 'error', error: '无法打开安装权限设置，请在系统设置中允许安装未知应用' })
  }
}

export async function retryInstallCachedNativeApk(): Promise<void> {
  if (!isNativeApp() || !state.latest) return
  try {
    const result = await AppUpdater.installCachedApk({
      ...(state.latest.sha256 ? { sha256: state.latest.sha256 } : {}),
    })
    if (result?.status === 'permission-required') {
      updateState({ status: 'permission-required', error: '' })
      return
    }
    updateState({ status: 'installing', error: '' })
  } catch (reason) {
    const message = reason instanceof Error ? reason.message : '安装包已失效，请重新下载'
    updateState({ status: 'error', error: message })
  }
}

export async function openNativeUpdateInBrowser(): Promise<void> {
  if (!state.latest?.apkUrl) return
  await openExternalUrl(state.latest.apkUrl)
}

export function dismissNativeUpdate(): void {
  if (state.status === 'downloading' || state.forceUpdate) return
  updateState({ dismissed: true })
}

export function initNativeUpdateListener(): () => void {
  if (!isNativeApp() || typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {}
  }

  let disposed = false
  let progressHandle: { remove: () => Promise<void> } | null = null

  void ensureCurrentVersion()

  void AppUpdater.addListener('downloadProgress', (event) => {
    if (disposed || state.status !== 'downloading') return
    updateState({
      progress: Math.max(0, Math.min(100, Math.round(event.progress || 0))),
      downloadedBytes: Math.max(0, event.downloadedBytes || 0),
      totalBytes: Math.max(0, event.totalBytes || state.totalBytes || 0),
    })
  }).then((handle) => {
    if (disposed) {
      void handle.remove()
    } else {
      progressHandle = handle
    }
  }).catch(() => undefined)

  const onVisibilityChange = () => {
    if (disposed || document.visibilityState !== 'visible') return
    if (state.status !== 'permission-required' || !state.latest) return
    void AppUpdater.canInstallPackages().then((result) => {
      if (!disposed && result?.allowed && state.status === 'permission-required') {
        void retryInstallCachedNativeApk()
      }
    }).catch(() => undefined)
  }

  document.addEventListener('visibilitychange', onVisibilityChange)

  const autoCheckTimer = window.setTimeout(() => {
    if (!disposed) {
      void checkForNativeUpdate({ force: false })
    }
  }, AUTO_CHECK_DELAY_MS)

  return () => {
    disposed = true
    window.clearTimeout(autoCheckTimer)
    document.removeEventListener('visibilitychange', onVisibilityChange)
    if (progressHandle) {
      void progressHandle.remove()
      progressHandle = null
    }
  }
}
