import { afterEach, describe, expect, it, vi } from 'vitest'

import * as nativeRuntime from '@/lib/nativeRuntime'
import { getWebNotificationSupport } from '@/lib/webNotifications'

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
