import { afterEach, describe, expect, it } from 'vitest'
import {
  DEFAULT_TRACKER_PUBLIC_ORIGIN,
  invokeNativeBackHandler,
  isNativeApp,
  resolveIsDarkTheme,
  resolveTrackerPublicOrigin,
  setNativeBackHandler,
  setNativePlatformDetectorForTests,
} from './nativeRuntime'
import { evaluateNativeUpdate } from './nativeAppUpdater'

describe('nativeRuntime', () => {
  afterEach(() => {
    setNativePlatformDetectorForTests(null)
    setNativeBackHandler(null)
  })

  it('respects test detector override for native vs web runtime', () => {
    setNativePlatformDetectorForTests(() => false)
    expect(isNativeApp()).toBe(false)
    setNativePlatformDetectorForTests(() => true)
    expect(isNativeApp()).toBe(true)
  })

  it('pins email/password redirect origin to production inside native shell or https://localhost', () => {
    setNativePlatformDetectorForTests(() => true)
    expect(resolveTrackerPublicOrigin('https://localhost')).toBe(DEFAULT_TRACKER_PUBLIC_ORIGIN)
    expect(resolveTrackerPublicOrigin('https://preview.example.com')).toBe(DEFAULT_TRACKER_PUBLIC_ORIGIN)

    setNativePlatformDetectorForTests(() => false)
    expect(resolveTrackerPublicOrigin('https://localhost')).toBe(DEFAULT_TRACKER_PUBLIC_ORIGIN)
    expect(resolveTrackerPublicOrigin('http://localhost:5173')).toBe('http://localhost:5173')
    expect(resolveTrackerPublicOrigin('https://tracker.zhuoheng.me')).toBe('https://tracker.zhuoheng.me')
  })

  it('dispatches and unregisters top-level native back handler cleanly', () => {
    expect(invokeNativeBackHandler()).toBe(false)
    const cleanup = setNativeBackHandler(() => true)
    expect(invokeNativeBackHandler()).toBe(true)
    cleanup()
    expect(invokeNativeBackHandler()).toBe(false)
  })

  it('detects dark mode from html.dark / html.light classes', () => {
    const darkDoc = { documentElement: { classList: { contains: (c: string) => c === 'dark' } } } as unknown as Document
    const lightDoc = { documentElement: { classList: { contains: (c: string) => c === 'light' } } } as unknown as Document
    expect(resolveIsDarkTheme(darkDoc)).toBe(true)
    expect(resolveIsDarkTheme(lightDoc)).toBe(false)
  })

  it('validates allowed hosts and forceUpdate rules in nativeAppUpdater', () => {
    const validSha = 'a'.repeat(64)
    const allowed = evaluateNativeUpdate(
      { versionCode: 1, versionName: '0.1.0' },
      {
        versionCode: 2,
        versionName: '0.2.0',
        apkUrl: 'https://tracker.zhuoheng.me/downloads/lexi-tracker-v0.2.0-2.apk',
        sha256: validSha,
        sizeBytes: 5_242_880,
        releaseNotes: ['修复问题'],
        minSupportedVersionCode: 2,
      },
    )
    expect(allowed.hasUpdate).toBe(true)
    expect(allowed.forceUpdate).toBe(true)
    expect(allowed.manifest?.sha256).toBe(validSha)

    const blockedHost = evaluateNativeUpdate(
      { versionCode: 1, versionName: '0.1.0' },
      {
        versionCode: 2,
        versionName: '0.2.0',
        apkUrl: 'https://evil.example.com/lexi-tracker.apk',
      },
    )
    expect(blockedHost.hasUpdate).toBe(false)
    expect(blockedHost.manifest).toBeNull()
  })
})
