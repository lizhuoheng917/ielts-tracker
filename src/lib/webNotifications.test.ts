import { afterEach, describe, expect, it, vi } from 'vitest'

import * as nativeRuntime from '@/lib/nativeRuntime'
import {
  markNotificationPermissionPrompted,
  NOTIFICATION_PROMPTED_VERSION_KEY,
  shouldShowNotificationPermissionPrompt,
} from '@/lib/nativeNotifications'
import {
  getWebNotificationSupport,
  markWebNotificationPrompted,
  shouldShowWebNotificationPrompt,
  WEB_NOTIFICATION_PROMPTED_KEY,
} from '@/lib/webNotifications'

function createMockWindow(options: {
  userAgent: string
  maxTouchPoints?: number
  standalone?: boolean
  mediaStandalone?: boolean
  permission?: NotificationPermission
  includeNotification?: boolean
}) {
  const base = {
    matchMedia: (query: string) => ({
      matches: query === '(display-mode: standalone)' ? Boolean(options.mediaStandalone) : false,
    }),
    navigator: {
      userAgent: options.userAgent,
      maxTouchPoints: options.maxTouchPoints ?? 0,
      standalone: Boolean(options.standalone),
    },
  } as unknown as Pick<Window, 'matchMedia' | 'navigator'> & { Notification?: typeof Notification }

  if (options.includeNotification !== false) {
    base.Notification = { permission: options.permission ?? 'default' } as unknown as typeof Notification
  }
  return base
}

describe('getWebNotificationSupport', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('returns unsupported inside native Android container', () => {
    vi.spyOn(nativeRuntime, 'isNativeApp').mockReturnValue(true)
    const win = createMockWindow({
      userAgent: 'Mozilla/5.0 (Linux; Android 14)',
      permission: 'granted',
    })
    expect(getWebNotificationSupport(win)).toEqual({
      supported: false,
      requiresInstall: false,
      permission: 'unsupported',
    })
  })

  it('reports requiresInstall on iOS Safari outside standalone PWA mode', () => {
    vi.spyOn(nativeRuntime, 'isNativeApp').mockReturnValue(false)
    const win = createMockWindow({
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
      maxTouchPoints: 5,
      standalone: false,
      mediaStandalone: false,
      includeNotification: false,
    })
    expect(getWebNotificationSupport(win)).toEqual({
      supported: false,
      requiresInstall: true,
      permission: 'unsupported',
    })
  })

  it.each<NotificationPermission>(['default', 'granted', 'denied'])(
    'detects %s permission on iOS Standalone PWA',
    (permission) => {
      vi.spyOn(nativeRuntime, 'isNativeApp').mockReturnValue(false)
      const win = createMockWindow({
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
        maxTouchPoints: 5,
        standalone: true,
        permission,
      })
      expect(getWebNotificationSupport(win)).toEqual({
        supported: true,
        requiresInstall: false,
        permission,
      })
    },
  )

  it('detects support and permission on desktop browsers', () => {
    vi.spyOn(nativeRuntime, 'isNativeApp').mockReturnValue(false)
    const win = createMockWindow({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
      permission: 'default',
    })
    expect(getWebNotificationSupport(win)).toEqual({
      supported: true,
      requiresInstall: false,
      permission: 'default',
    })
  })
})

describe('notification permission prompt helpers', () => {
  const storage = new Map<string, string>()

  afterEach(() => {
    storage.clear()
    vi.unstubAllGlobals()
  })

  function stubLocalStorage() {
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storage.set(key, String(value))
      },
      removeItem: (key: string) => {
        storage.delete(key)
      },
    })
  }

  it('tracks native prompted version per user', () => {
    stubLocalStorage()
    expect(shouldShowNotificationPermissionPrompt(6, 'user-a')).toBe(true)
    expect(shouldShowNotificationPermissionPrompt(0, 'user-a')).toBe(false)
    expect(shouldShowNotificationPermissionPrompt(6, '')).toBe(false)

    markNotificationPermissionPrompted(6, 'user-a')
    expect(storage.get(`${NOTIFICATION_PROMPTED_VERSION_KEY}:user-a`)).toBe('6')
    expect(shouldShowNotificationPermissionPrompt(6, 'user-a')).toBe(false)
    expect(shouldShowNotificationPermissionPrompt(7, 'user-a')).toBe(true)
    expect(shouldShowNotificationPermissionPrompt(6, 'user-b')).toBe(true)
  })

  it('tracks web prompted version per user', () => {
    stubLocalStorage()
    expect(shouldShowWebNotificationPrompt('v1', 'user-a')).toBe(true)
    expect(shouldShowWebNotificationPrompt('', 'user-a')).toBe(false)
    expect(shouldShowWebNotificationPrompt('v1', '')).toBe(false)

    markWebNotificationPrompted('v1', 'user-a')
    expect(storage.get(`${WEB_NOTIFICATION_PROMPTED_KEY}:user-a`)).toBe('v1')
    expect(shouldShowWebNotificationPrompt('v1', 'user-a')).toBe(false)
    expect(shouldShowWebNotificationPrompt('v2', 'user-a')).toBe(true)
    expect(shouldShowWebNotificationPrompt('v1', 'user-b')).toBe(true)
  })
})
