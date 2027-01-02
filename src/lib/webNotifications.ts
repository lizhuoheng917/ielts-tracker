import type { NotificationDeepLinkRoute } from '@/lib/nativeNotifications'
import { isNativeApp } from '@/lib/nativeRuntime'
import { isIosSafariDevice, isStandaloneDisplayMode } from '@/lib/pwaRuntime'

export type WebNotificationPermissionState = 'granted' | 'denied' | 'default' | 'unsupported'

export interface WebNotificationSupport {
  supported: boolean
  requiresInstall: boolean
  permission: WebNotificationPermissionState
}

const TRACKER_NOTIFICATION_ICON = '/brand/lexi-tracker-icon-192.png'
export const WEB_NOTIFICATION_PROMPTED_KEY = 'lexi-tracker-web-notif-prompted-v1'

/**
 * Detects whether the current non-native browser / iOS Standalone PWA supports
 * OS-level Web Notifications and reports its current permission state.
 */
export function getWebNotificationSupport(
  win: (Pick<Window, 'matchMedia' | 'navigator'> & { Notification?: typeof Notification }) | undefined = typeof window === 'undefined' ? undefined : window,
): WebNotificationSupport {
  if (isNativeApp() || !win) {
    return { supported: false, requiresInstall: false, permission: 'unsupported' }
  }
  const userAgent = win.navigator?.userAgent || ''
  const maxTouchPoints = win.navigator?.maxTouchPoints || 0
  const iosSafari = isIosSafariDevice(userAgent, maxTouchPoints)
  const standalone = isStandaloneDisplayMode(win)
  if (iosSafari && !standalone) {
    return { supported: false, requiresInstall: true, permission: 'unsupported' }
  }
  if (!('Notification' in win) || !win.Notification) {
    return { supported: false, requiresInstall: false, permission: 'unsupported' }
  }
  const raw = win.Notification.permission
  const permission: WebNotificationPermissionState = raw === 'granted' || raw === 'denied' || raw === 'default'
    ? raw
    : 'unsupported'
  return {
    supported: permission !== 'unsupported',
    requiresInstall: false,
    permission,
  }
}

export async function requestWebNotificationPermission(): Promise<WebNotificationSupport> {
  const current = getWebNotificationSupport()
  if (!current.supported || typeof window === 'undefined' || !('Notification' in window)) {
    return current
  }
  try {
    await window.Notification.requestPermission()
  } catch {
    // Return latest readable status below.
  }
  return getWebNotificationSupport()
}

export async function showWebNotification(options: {
  title: string
  body: string
  tag?: string
  route?: NotificationDeepLinkRoute
}): Promise<boolean> {
  const support = getWebNotificationSupport()
  if (!support.supported || support.permission !== 'granted') return false
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false

  const payload: NotificationOptions = {
    body: options.body,
    icon: TRACKER_NOTIFICATION_ICON,
    badge: TRACKER_NOTIFICATION_ICON,
    tag: options.tag || `lexi-tracker-${options.route || 'home'}`,
    data: { route: options.route || 'home' },
  }

  // Prefer ServiceWorkerRegistration.showNotification (required on iOS 16.4+ Standalone PWA).
  if ('serviceWorker' in navigator) {
    try {
      const registration = await navigator.serviceWorker.getRegistration()
      if (registration && typeof registration.showNotification === 'function') {
        await registration.showNotification(options.title, payload)
        return true
      }
    } catch {
      // Fall through to window.Notification on desktop browsers without active SW.
    }
  }

  if ('Notification' in window) {
    try {
      const notification = new window.Notification(options.title, payload)
      notification.onclick = () => {
        try {
          window.focus()
          notification.close()
        } catch {
          // Ignore focus/close errors.
        }
      }
      return true
    } catch {
      return false
    }
  }
  return false
}

export function shouldShowWebNotificationPrompt(version: string, userId?: string): boolean {
  const normalized = version.trim()
  if (!normalized || !userId) return false
  try {
    if (typeof localStorage === 'undefined') return false
    return localStorage.getItem(`${WEB_NOTIFICATION_PROMPTED_KEY}:${userId}`) !== normalized
  } catch {
    return false
  }
}

export function markWebNotificationPrompted(version: string, userId?: string): void {
  const normalized = version.trim()
  if (!normalized || !userId) return
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(`${WEB_NOTIFICATION_PROMPTED_KEY}:${userId}`, normalized)
  } catch {
    // Ignore storage errors.
  }
}
