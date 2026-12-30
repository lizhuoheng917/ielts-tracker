import { describe, expect, it } from 'vitest'

import {
  isIosSafariDevice,
  isRemoteBuildNewer,
  parseRemoteUpdateDetails,
  readInstallDismissed,
  resolveInstallMode,
  TRACKER_PWA_INSTALL_DISMISSED_KEY,
  TRACKER_SW_URL,
  writeInstallDismissed,
} from './pwaRuntime'

describe('Tracker PWA runtime helpers', () => {
  it('uses the expected service worker URL', () => {
    expect(TRACKER_SW_URL).toBe('/sw.js?v=lexi-tracker-shell-v2')
  })

  it('detects newer remote buildId accurately', () => {
    expect(isRemoteBuildNewer('abc-1', { buildId: 'abc-1' })).toBeNull()
    expect(isRemoteBuildNewer('abc-1', { buildId: 'def-2' })).toBe('def-2')
    expect(isRemoteBuildNewer('', { buildId: 'def-2' })).toBeNull()
    expect(isRemoteBuildNewer('abc-1', {})).toBeNull()
    expect(isRemoteBuildNewer('abc-1', null)).toBeNull()
  })

  it('parses, sanitizes, and truncates remote update details safely', () => {
    expect(parseRemoteUpdateDetails({
      version: '  2026.12.30.1  ',
      notes: [
        '  修复雷达图刻度  ',
        '',
        123,
        ...Array.from({ length: 12 }, (_, idx) => `第${idx + 1}条${'长'.repeat(200)}`),
      ],
    })).toEqual({
      versionLabel: '2026.12.30.1',
      notes: [
        '修复雷达图刻度',
        ...Array.from({ length: 9 }, (_, idx) => `第${idx + 1}条${'长'.repeat(200)}`.slice(0, 160)),
      ],
    })

    expect(parseRemoteUpdateDetails(null)).toEqual({ versionLabel: null, notes: [] })
    expect(parseRemoteUpdateDetails({ version: '   ', notes: 'invalid' })).toEqual({
      versionLabel: null,
      notes: [],
    })
  })

  it('detects iOS Safari and iPadOS Safari only', () => {
    const iosSafariUA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
    const iosChromeUA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0.0.0 Mobile/15E148 Safari/604.1'
    const androidUA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'
    const macSafariUA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'

    expect(isIosSafariDevice(iosSafariUA, 5)).toBe(true)
    expect(isIosSafariDevice(iosChromeUA, 5)).toBe(false)
    expect(isIosSafariDevice(androidUA, 5)).toBe(false)
    expect(isIosSafariDevice(macSafariUA, 0)).toBe(false)
    expect(isIosSafariDevice(macSafariUA, 5)).toBe(true)
  })

  it('resolves install mode across standalone, prompt, and iOS states', () => {
    const iosSafariUA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
    const androidUA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'

    expect(resolveInstallMode({
      isStandalone: true,
      hasDeferredPrompt: true,
      userAgent: iosSafariUA,
      maxTouchPoints: 5,
    })).toBe('none')

    expect(resolveInstallMode({
      isStandalone: false,
      hasDeferredPrompt: true,
      userAgent: androidUA,
    })).toBe('prompt')

    expect(resolveInstallMode({
      isStandalone: false,
      hasDeferredPrompt: false,
      userAgent: iosSafariUA,
      maxTouchPoints: 5,
    })).toBe('ios')

    expect(resolveInstallMode({
      isStandalone: false,
      hasDeferredPrompt: false,
      userAgent: androidUA,
    })).toBe('none')
  })

  it('persists install banner dismissal state', () => {
    const store = new Map<string, string>()
    const fakeStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value) },
      removeItem: (key: string) => { store.delete(key) },
    }

    expect(readInstallDismissed(fakeStorage)).toBe(false)
    writeInstallDismissed(true, fakeStorage)
    expect(store.get(TRACKER_PWA_INSTALL_DISMISSED_KEY)).toBe('1')
    expect(readInstallDismissed(fakeStorage)).toBe(true)
    writeInstallDismissed(false, fakeStorage)
    expect(readInstallDismissed(fakeStorage)).toBe(false)
  })
})
