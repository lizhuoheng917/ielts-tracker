import { useEffect, useState } from 'react'

export const TRACKER_PWA_INSTALL_DISMISSED_KEY = 'lexi-tracker-pwa-install-dismissed-v1'
export const TRACKER_SW_URL = '/sw.js?v=lexi-tracker-shell-v1'

export type TrackerPwaInstallMode = 'prompt' | 'ios' | 'none'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

export interface TrackerPwaRuntimeState {
  updateAvailable: boolean
  isOnline: boolean
  installMode: TrackerPwaInstallMode
  installDismissed: boolean
  isStandalone: boolean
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
let registrationRef: ServiceWorkerRegistration | null = null
let deferredPrompt: BeforeInstallPromptEvent | null = null
const listeners = new Set<Listener>()

let state: TrackerPwaRuntimeState = {
  updateAvailable: false,
  isOnline: typeof navigator === 'undefined' ? true : navigator.onLine !== false,
  installMode: 'none',
  installDismissed: false,
  isStandalone: false,
}

function emit(patch: Partial<TrackerPwaRuntimeState>) {
  state = { ...state, ...patch }
  listeners.forEach((listener) => listener())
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

function watchInstallingWorker(registration: ServiceWorkerRegistration) {
  if (registration.waiting && navigator.serviceWorker.controller) {
    emit({ updateAvailable: true })
  }
  const installing = registration.installing
  if (!installing) return
  installing.addEventListener('statechange', () => {
    if (installing.state === 'installed' && navigator.serviceWorker.controller) {
      emit({ updateAvailable: true })
    }
  })
}

export function initTrackerPwaListeners(): void {
  if (initialized || typeof window === 'undefined') return
  initialized = true
  syncInstallState()

  window.addEventListener('online', () => emit({ isOnline: true }))
  window.addEventListener('offline', () => emit({ isOnline: false }))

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
  if (typeof window === 'undefined') return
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
    }).catch(() => undefined)
  })
}

export function applyTrackerPwaUpdate(): boolean {
  const waiting = registrationRef?.waiting
  if (!waiting) {
    emit({ updateAvailable: false })
    return false
  }
  waiting.postMessage({ type: 'SKIP_WAITING' })
  return true
}

export async function checkForTrackerPwaUpdate(): Promise<'updated' | 'up-to-date' | 'unavailable'> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return 'unavailable'
  try {
    const registration = registrationRef ?? (await navigator.serviceWorker.getRegistration()) ?? null
    if (!registration) return 'unavailable'
    registrationRef = registration
    await registration.update()
    if (registration.waiting && navigator.serviceWorker.controller) {
      emit({ updateAvailable: true })
      return 'updated'
    }
    if (registration.installing) {
      watchInstallingWorker(registration)
      return 'updated'
    }
    return 'up-to-date'
  } catch {
    return 'unavailable'
  }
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
