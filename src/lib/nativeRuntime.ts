import { Capacitor, registerPlugin } from '@capacitor/core'
import { App } from '@capacitor/app'
import { Browser } from '@capacitor/browser'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { StatusBar, Style } from '@capacitor/status-bar'

const LIGHT_STATUS_BG = '#f9fafb'
const DARK_STATUS_BG = '#0d1017'
const NATIVE_ROOT_CLASS = 'is-native-app'
const NATIVE_VIEWPORT_CONTENT = 'width=device-width, initial-scale=1.0, maximum-scale=1.0, minimum-scale=1.0, user-scalable=no, viewport-fit=cover'
const EXIT_CONFIRM_WINDOW_MS = 2000
const EXIT_TOAST_ID = 'lexi-tracker-native-exit-toast'
const BASE64_CHUNK_SIZE = 0x8000
export const LEXI_WORDS_ANDROID_PACKAGE = 'me.zhuoheng.lexi.words'
export const DEFAULT_TRACKER_PUBLIC_ORIGIN = 'https://tracker.zhuoheng.me'

type AppLauncherPluginInterface = {
  launchPackage(options: { packageName: string }): Promise<{ launched: boolean }>
}

const AppLauncher = registerPlugin<AppLauncherPluginInterface>('AppLauncher')

let nativeDetectorOverride: (() => boolean) | null = null
let nativeBackHandler: (() => boolean) | null = null
let activeToastTimer: number | null = null

/** Registers a top-level Android hardware back button handler. Returns true when handled. */
export function setNativeBackHandler(handler: (() => boolean) | null): () => void {
  nativeBackHandler = handler
  return () => {
    if (nativeBackHandler === handler) {
      nativeBackHandler = null
    }
  }
}

/** Invokes the registered native back handler (exported for deterministic unit tests). */
export function invokeNativeBackHandler(): boolean {
  return nativeBackHandler ? nativeBackHandler() : false
}

/** Allows unit tests to simulate native vs. web runtime without mutating Capacitor globals. */
export function setNativePlatformDetectorForTests(detector: (() => boolean) | null): void {
  nativeDetectorOverride = detector
}

export function isNativeApp(): boolean {
  if (nativeDetectorOverride) return nativeDetectorOverride()
  try {
    return Capacitor.isNativePlatform()
  } catch {
    return false
  }
}

/**
 * Resolves the public web origin used in email confirmation and password reset links.
 * Inside Capacitor WebView the local origin is `https://localhost`, which cannot be
 * opened from external mail clients, so native builds always pin to production.
 */
export function resolveTrackerPublicOrigin(rawOrigin?: string): string {
  const candidate = rawOrigin ?? (typeof window !== 'undefined' ? window.location.origin : DEFAULT_TRACKER_PUBLIC_ORIGIN)
  if (isNativeApp()) return DEFAULT_TRACKER_PUBLIC_ORIGIN
  try {
    const parsed = new URL(candidate)
    if (parsed.hostname === 'localhost' && parsed.protocol === 'https:' && !parsed.port) {
      return DEFAULT_TRACKER_PUBLIC_ORIGIN
    }
    return parsed.origin
  } catch {
    return DEFAULT_TRACKER_PUBLIC_ORIGIN
  }
}

export function resolveIsDarkTheme(
  doc: Document | undefined = typeof document === 'undefined' ? undefined : document,
): boolean {
  if (doc?.documentElement?.classList?.contains('dark')) return true
  if (doc?.documentElement?.classList?.contains('light')) return false
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches
  }
  return false
}

export async function syncNativeStatusBar(): Promise<void> {
  if (!isNativeApp()) return
  const dark = resolveIsDarkTheme()
  try {
    await StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light })
    if (Capacitor.getPlatform() === 'android') {
      await StatusBar.setBackgroundColor({ color: dark ? DARK_STATUS_BG : LIGHT_STATUS_BG })
    }
  } catch {
    // Ignore status bar failures on unsupported WebView environments.
  }
}

function removeExitToast(): void {
  if (typeof window !== 'undefined' && activeToastTimer !== null) {
    window.clearTimeout(activeToastTimer)
    activeToastTimer = null
  }
  if (typeof document !== 'undefined') {
    document.getElementById(EXIT_TOAST_ID)?.remove()
  }
}

function showExitToast(): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return
  removeExitToast()
  const toast = document.createElement('div')
  toast.id = EXIT_TOAST_ID
  toast.setAttribute('role', 'status')
  toast.setAttribute('aria-live', 'polite')
  toast.textContent = '再按一次返回键退出 Lexi Tracker'
  const dark = resolveIsDarkTheme()
  Object.assign(toast.style, {
    position: 'fixed',
    left: '50%',
    bottom: 'calc(28px + env(safe-area-inset-bottom, 0px))',
    transform: 'translateX(-50%)',
    zIndex: '2147483647',
    padding: '10px 18px',
    borderRadius: '999px',
    fontSize: '13px',
    fontWeight: '600',
    letterSpacing: '0.01em',
    whiteSpace: 'nowrap',
    pointerEvents: 'none',
    boxShadow: dark ? '0 8px 24px rgba(0, 0, 0, 0.45)' : '0 8px 24px rgba(24, 28, 46, 0.22)',
    backgroundColor: dark ? '#1e2235' : '#181c2e',
    color: '#f8fafc',
  })
  document.body.appendChild(toast)
  activeToastTimer = window.setTimeout(() => {
    removeExitToast()
  }, EXIT_CONFIRM_WINDOW_MS)
}

function tryDismissOpenModal(): boolean {
  if (typeof document === 'undefined') return false
  const openModal = document.querySelector('[role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"]')
  if (!openModal) return false

  const escapeEvent = new KeyboardEvent('keydown', {
    key: 'Escape',
    code: 'Escape',
    bubbles: true,
    cancelable: true,
  })
  const notCancelled = document.dispatchEvent(escapeEvent)
  if (!notCancelled) return true

  const windowEscape = new KeyboardEvent('keydown', {
    key: 'Escape',
    code: 'Escape',
    bubbles: true,
    cancelable: true,
  })
  window.dispatchEvent(windowEscape)
  return true
}

export function applyNativeViewportAndRootClass(
  doc: Document | undefined = typeof document === 'undefined' ? undefined : document,
): () => void {
  if (!doc?.documentElement) return () => {}
  doc.documentElement.classList?.add(NATIVE_ROOT_CLASS)
  const meta = doc.querySelector?.('meta[name="viewport"]') as HTMLMetaElement | null
  const previousContent = meta ? meta.getAttribute('content') : null
  if (meta) {
    meta.setAttribute('content', NATIVE_VIEWPORT_CONTENT)
  }
  return () => {
    doc.documentElement.classList?.remove(NATIVE_ROOT_CLASS)
    if (meta) {
      if (previousContent === null) meta.removeAttribute('content')
      else meta.setAttribute('content', previousContent)
    }
  }
}

/**
 * Initializes native shell integrations (status bar theme sync, viewport lock, and Android back button handling).
 * Returns a cleanup callback. On Web platforms this is a complete no-op.
 */
export function initNativeShell(): () => void {
  if (!isNativeApp() || typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {}
  }

  let disposed = false
  let lastBackPressAt = 0
  let backButtonHandle: { remove: () => Promise<void> } | null = null

  const restoreViewport = applyNativeViewportAndRootClass(document)
  void syncNativeStatusBar()

  const observer = new MutationObserver(() => {
    void syncNativeStatusBar()
  })
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class'],
  })

  const media = typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null
  const onMediaChange = () => {
    void syncNativeStatusBar()
  }
  if (media) {
    if (typeof media.addEventListener === 'function') media.addEventListener('change', onMediaChange)
    else media.addListener(onMediaChange)
  }

  void App.addListener('backButton', ({ canGoBack }) => {
    if (disposed) return
    if (nativeBackHandler && nativeBackHandler()) return
    if (tryDismissOpenModal()) return
    if (canGoBack && window.history.length > 1) {
      window.history.back()
      return
    }
    const now = Date.now()
    if (now - lastBackPressAt < EXIT_CONFIRM_WINDOW_MS) {
      removeExitToast()
      void App.exitApp()
      return
    }
    lastBackPressAt = now
    showExitToast()
  }).then((handle) => {
    if (disposed) {
      void handle.remove()
    } else {
      backButtonHandle = handle
    }
  }).catch(() => undefined)

  return () => {
    disposed = true
    observer.disconnect()
    if (media) {
      if (typeof media.removeEventListener === 'function') media.removeEventListener('change', onMediaChange)
      else media.removeListener(onMediaChange)
    }
    removeExitToast()
    restoreViewport()
    if (backButtonHandle) {
      void backButtonHandle.remove()
      backButtonHandle = null
    }
  }
}

export async function openExternalUrl(url: string): Promise<void> {
  if (isNativeApp()) {
    await Browser.open({ url })
    return
  }
  if (typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer')
  }
}

/**
 * In native Android builds, tries launching the companion Lexi Words app directly.
 * Falls back to opening the web URL in Chrome Custom Tabs when not installed.
 */
export async function openLexiWordsAppOrWeb(url: string): Promise<void> {
  if (isNativeApp() && Capacitor.getPlatform() === 'android') {
    try {
      const result = await AppLauncher.launchPackage({ packageName: LEXI_WORDS_ANDROID_PACKAGE })
      if (result?.launched) return
    } catch {
      // Fall through to in-app browser fallback.
    }
  }
  await openExternalUrl(url)
}

/** Converts a Blob to a base64 string in fixed chunks to avoid call-stack overflow on large files. */
export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  if (bytes.length === 0) return ''
  let binary = ''
  for (let offset = 0; offset < bytes.length; offset += BASE64_CHUNK_SIZE) {
    const chunk = bytes.subarray(offset, offset + BASE64_CHUNK_SIZE)
    let chunkStr = ''
    for (let i = 0; i < chunk.length; i++) {
      chunkStr += String.fromCharCode(chunk[i])
    }
    binary += chunkStr
  }
  return btoa(binary)
}

export async function shareNativeFile(params: {
  fileName: string
  blob: Blob
  title?: string
  text?: string
}): Promise<void> {
  const safeName = params.fileName.replace(/[\\/]+/g, '_')
  const data = await blobToBase64(params.blob)
  await Filesystem.writeFile({
    path: safeName,
    data,
    directory: Directory.Cache,
  })
  const { uri } = await Filesystem.getUri({
    path: safeName,
    directory: Directory.Cache,
  })
  await Share.share({
    title: params.title,
    text: params.text,
    files: [uri],
    dialogTitle: params.title,
  })
}

export async function downloadOrShareTextFile(params: {
  fileName: string
  content: string
  mimeType?: string
  title?: string
}): Promise<void> {
  const blob = new Blob([params.content], { type: params.mimeType ?? 'text/plain;charset=utf-8' })
  if (isNativeApp()) {
    await shareNativeFile({
      fileName: params.fileName,
      blob,
      title: params.title ?? params.fileName,
    })
    return
  }
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = params.fileName
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000)
}
