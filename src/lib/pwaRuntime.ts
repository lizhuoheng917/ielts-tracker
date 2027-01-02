import { useEffect, useState } from 'react'
import { isNativeApp } from '@/lib/nativeRuntime'

declare const __APP_BUILD_ID__: string | undefined

export const TRACKER_PWA_INSTALL_DISMISSED_KEY = 'lexi-tracker-pwa-install-dismissed-v1'
export const TRACKER_SW_URL = '/sw.js?v=lexi-tracker-shell-v2'
const TRACKER_CACHE_PREFIX = 'lexi-tracker-shell-'
const UPDATE_CHECK_MIN_INTERVAL_MS = 25_000
const UPDATE_POLL_INTERVAL_MS = 3 * 60_000

export type TrackerPwaInstallMode = 'prompt' | 'ios' | 'none'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

export interface TrackerPwaRuntimeState {
  updateAvailable: boolean
  updateDismissed: boolean
  updateVersionLabel: string | null
  updateNotes: string[]
  isOnline: boolean
  installMode: TrackerPwaInstallMode
  installDismissed: boolean
  isStandalone: boolean
}

function getCurrentBuildId(): string {
  try {
    return typeof __APP_BUILD_ID__ === 'string' ? __APP_BUILD_ID__.trim() : ''
  } catch {
    return ''
  }
}

export function parseRemoteUpdateDetails(remotePayload: unknown): {
  versionLabel: string | null
  notes: string[]
} {
  if (!remotePayload || typeof remotePayload !== 'object' || Array.isArray(remotePayload)) {
    return { versionLabel: null, notes: [] }
  }
  const record = remotePayload as { version?: unknown; notes?: unknown }
  const versionLabel = typeof record.version === 'string' && record.version.trim().length > 0
    ? record.version.trim().slice(0, 32)
    : null
  const notes = Array.isArray(record.notes)
    ? record.notes
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((item) => item.trim().slice(0, 160))
        .slice(0, 10)
    : []
  return { versionLabel, notes }
}

export function isRemoteBuildNewer(currentBuildId: string, remotePayload: unknown): string | null {
  const current = currentBuildId.trim()
  if (!current || !remotePayload || typeof remotePayload !== 'object') return null
  const remoteId = (remotePayload as { buildId?: unknown }).buildId
  if (typeof remoteId !== 'string') return null
  const normalizedRemote = remoteId.trim()
  if (!normalizedRemote || normalizedRemote === current) return null
  return normalizedRemote
}

export function isStandaloneDisplayMode(win: Pick<Window, 'matchMedia' | 'navigator'> = window): boolean {
  const mediaStandalone = typeof win.matchMedia === 'function'
    && win.matchMedia('(display-mode: standalone)').matches
  const iosStandalone = Boolean((win.navigator as Navigator & { standalone?: boolean }).standalone)
  return mediaStandalone || iosStandalone
}

export function isIosSafariDevice(userAgent: string, maxTouchPoints = 0): boolean {
  const isIos = /iPad|iPhone|iPod/i.test(userAgent)
    || (/Macintosh/i.test(userAgent) && maxTouchPoints > 1)
  if (!isIos) return false
  const isOtherBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|MicroMessenger|QQ\/|DingTalk/i.test(userAgent)
  return /Safari/i.test(userAgent) && !isOtherBrowser
}

export function readInstallDismissed(storage?: Pick<Storage, 'getItem'> | null): boolean {
  try {
    return (storage ?? window.localStorage).getItem(TRACKER_PWA_INSTALL_DISMISSED_KEY) === '1'
  } catch {
    return false
  }
}

export function writeInstallDismissed(
  dismissed: boolean,
  storage?: Pick<Storage, 'setItem' | 'removeItem'> | null,
): void {
  try {
    const target = storage ?? window.localStorage
    if (dismissed) target.setItem(TRACKER_PWA_INSTALL_DISMISSED_KEY, '1')
    else target.removeItem(TRACKER_PWA_INSTALL_DISMISSED_KEY)
  } catch {
    // Ignore storage failures in restricted browsing modes.
  }
}

export function resolveInstallMode(options: {
  isStandalone: boolean
  hasDeferredPrompt: boolean
  userAgent: string
  maxTouchPoints?: number
}): TrackerPwaInstallMode {
  if (options.isStandalone) return 'none'
  if (options.hasDeferredPrompt) return 'prompt'
  if (isIosSafariDevice(options.userAgent, options.maxTouchPoints ?? 0)) return 'ios'
  return 'none'
}

type Listener = () => void

let initialized = false
let reloading = false
let lastCheckAt = 0
let detectedBuildId: string | null = null
let registrationRef: ServiceWorkerRegistration | null = null
let deferredPrompt: BeforeInstallPromptEvent | null = null
let pollTimer: number | null = null
const listeners = new Set<Listener>()

let state: TrackerPwaRuntimeState = {
  updateAvailable: false,
  updateDismissed: false,
  updateVersionLabel: null,
  updateNotes: [],
  isOnline: typeof navigator === 'undefined' ? true : navigator.onLine !== false,
  installMode: 'none',
  installDismissed: false,
  isStandalone: false,
}

function emit(patch: Partial<TrackerPwaRuntimeState>) {
  state = { ...state, ...patch }
  listeners.forEach((listener) => listener())
}

function markUpdateDetected(
  newBuildId?: string | null,
  details?: { versionLabel: string | null; notes: string[] },
) {
  const detailsPatch = details
    ? {
        updateVersionLabel: details.versionLabel,
        updateNotes: details.notes,
      }
    : {}
  if (newBuildId) {
    const isNewerBuild = newBuildId !== detectedBuildId
    detectedBuildId = newBuildId
    emit({
      updateAvailable: true,
      updateDismissed: isNewerBuild ? false : state.updateDismissed,
      ...detailsPatch,
    })
    return
  }
  emit({
    updateAvailable: true,
    updateDismissed: state.updateAvailable ? state.updateDismissed : false,
    ...detailsPatch,
  })
}

function syncInstallState() {
  if (typeof window === 'undefined') return
  const isStandalone = isStandaloneDisplayMode(window)
  emit({
    isStandalone,
    installDismissed: readInstallDismissed(),
    installMode: resolveInstallMode({
      isStandalone,
      hasDeferredPrompt: Boolean(deferredPrompt),
      userAgent: window.navigator.userAgent,
      maxTouchPoints: window.navigator.maxTouchPoints,
    }),
  })
}

let notesHydrationInFlight = false

async function hydrateRemoteUpdateNotes(): Promise<void> {
  if (!import.meta.env.PROD || typeof fetch !== 'function' || notesHydrationInFlight) return
  notesHydrationInFlight = true
  try {
    const response = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' })
    if (!response.ok) return
    const payload: unknown = await response.json()
    const details = parseRemoteUpdateDetails(payload)
    if (details.notes.length > 0 || details.versionLabel) {
      emit({
        updateVersionLabel: details.versionLabel,
        updateNotes: details.notes,
      })
    }
  } catch {
    // Best-effort hydration; UI has a graceful fallback message.
  } finally {
    notesHydrationInFlight = false
  }
}

function watchInstallingWorker(registration: ServiceWorkerRegistration) {
  if (registration.waiting && navigator.serviceWorker.controller) {
    markUpdateDetected()
    if (state.updateNotes.length === 0) void hydrateRemoteUpdateNotes()
  }
  const installing = registration.installing
  if (!installing) return
  installing.addEventListener('statechange', () => {
    if (installing.state === 'installed' && navigator.serviceWorker.controller) {
      markUpdateDetected()
      if (state.updateNotes.length === 0) void hydrateRemoteUpdateNotes()
    }
  })
}

export function initTrackerPwaListeners(): void {
  if (initialized || typeof window === 'undefined' || isNativeApp()) return
  initialized = true
  syncInstallState()

  window.addEventListener('online', () => {
    emit({ isOnline: true })
    void checkForTrackerPwaUpdate({ force: true })
  })
  window.addEventListener('offline', () => emit({ isOnline: false }))

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void checkForTrackerPwaUpdate()
    }
  })
  window.addEventListener('focus', () => {
    void checkForTrackerPwaUpdate()
  })
  window.addEventListener('pageshow', () => {
    void checkForTrackerPwaUpdate()
  })

  if (pollTimer === null && import.meta.env.PROD) {
    pollTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine !== false) {
        void checkForTrackerPwaUpdate()
      }
    }, UPDATE_POLL_INTERVAL_MS)
  }

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    deferredPrompt = event as BeforeInstallPromptEvent
    syncInstallState()
  })

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null
    emit({ isStandalone: true, installMode: 'none', installDismissed: true })
  })

  if (typeof window.matchMedia === 'function') {
    const media = window.matchMedia('(display-mode: standalone)')
    const onChange = () => syncInstallState()
    if (typeof media.addEventListener === 'function') media.addEventListener('change', onChange)
    else media.addListener(onChange)
  }
}

export function registerTrackerServiceWorker(swUrl = TRACKER_SW_URL): void {
  if (typeof window === 'undefined' || isNativeApp()) return
  initTrackerPwaListeners()
  if (!('serviceWorker' in navigator)) return

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return
    reloading = true
    window.location.reload()
  })

  window.addEventListener('load', () => {
    void navigator.serviceWorker.register(swUrl).then((registration) => {
      registrationRef = registration
      watchInstallingWorker(registration)
      registration.addEventListener('updatefound', () => {
        watchInstallingWorker(registration)
      })
      void checkForTrackerPwaUpdate({ force: true })
    }).catch(() => undefined)
  })
}

export function applyTrackerPwaUpdate(): boolean {
  if (typeof window === 'undefined') return false
  const waiting = registrationRef?.waiting
  if (waiting) {
    waiting.postMessage({ type: 'SKIP_WAITING' })
    window.setTimeout(() => {
      if (!reloading) {
        reloading = true
        window.location.reload()
      }
    }, 1500)
    return true
  }
  const reloadAfterClear = () => {
    if (reloading) return
    reloading = true
    window.location.reload()
  }
  if ('caches' in window) {
    void caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith(TRACKER_CACHE_PREFIX)).map((key) => caches.delete(key))))
      .finally(reloadAfterClear)
    return true
  }
  reloadAfterClear()
  return true
}

export function dismissTrackerPwaUpdate(): void {
  emit({ updateDismissed: true })
}

export async function checkForTrackerPwaUpdate(options: { force?: boolean } = {}): Promise<'updated' | 'up-to-date' | 'unavailable'> {
  if (isNativeApp() || typeof window === 'undefined' || typeof navigator === 'undefined') return 'unavailable'
  if (navigator.onLine === false) return 'unavailable'
  const now = Date.now()
  if (!options.force && now - lastCheckAt < UPDATE_CHECK_MIN_INTERVAL_MS) {
    return state.updateAvailable ? 'updated' : 'up-to-date'
  }
  lastCheckAt = now

  let foundUpdate = false
  let checkedAnything = false

  if ('serviceWorker' in navigator) {
    try {
      const registration = registrationRef ?? (await navigator.serviceWorker.getRegistration()) ?? null
      if (registration) {
        checkedAnything = true
        registrationRef = registration
        await registration.update()
        if (registration.waiting && navigator.serviceWorker.controller) {
          markUpdateDetected()
          foundUpdate = true
        } else if (registration.installing) {
          watchInstallingWorker(registration)
        }
      }
    } catch {
      // Fall through to version.json check.
    }
  }

  const currentBuildId = getCurrentBuildId()
  if (import.meta.env.PROD && currentBuildId) {
    try {
      const response = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' })
      if (response.ok) {
        checkedAnything = true
        const payload: unknown = await response.json()
        const details = parseRemoteUpdateDetails(payload)
        const newerBuildId = isRemoteBuildNewer(currentBuildId, payload)
        if (newerBuildId) {
          markUpdateDetected(newerBuildId, details)
          foundUpdate = true
        } else if ((foundUpdate || state.updateAvailable) && (details.notes.length > 0 || details.versionLabel)) {
          emit({
            updateVersionLabel: details.versionLabel,
            updateNotes: details.notes,
          })
        }
      }
    } catch {
      // Ignore transient network errors.
    }
  }

  if (foundUpdate) return 'updated'
  return checkedAnything ? 'up-to-date' : 'unavailable'
}

export async function triggerTrackerPwaInstall(): Promise<boolean> {
  if (!deferredPrompt) return false
  const promptEvent = deferredPrompt
  deferredPrompt = null
  try {
    await promptEvent.prompt()
    const choice = await promptEvent.userChoice
    if (choice.outcome === 'accepted') {
      emit({ installMode: 'none', installDismissed: true, isStandalone: true })
      return true
    }
    syncInstallState()
    return false
  } catch {
    syncInstallState()
    return false
  }
}

export function dismissTrackerPwaInstall(): void {
  writeInstallDismissed(true)
  emit({ installDismissed: true })
}

export function useTrackerPwaRuntime(): TrackerPwaRuntimeState {
  const [snapshot, setSnapshot] = useState<TrackerPwaRuntimeState>(() => {
    initTrackerPwaListeners()
    return state
  })

  useEffect(() => {
    initTrackerPwaListeners()
    const listener = () => setSnapshot(state)
    listeners.add(listener)
    setSnapshot(state)
    return () => {
      listeners.delete(listener)
    }
  }, [])

  return snapshot
}
