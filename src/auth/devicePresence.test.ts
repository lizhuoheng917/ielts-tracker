import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  INACTIVE_DEVICE_RETENTION_DAYS,
  MAX_DEVICES_PER_PRODUCT,
  TRACKER_DEVICE_EVICTED_MESSAGE,
  consumeDeviceEvictedNotice,
  describeCurrentDevice,
  parseRegisterDevicePresenceResult,
  writeDeviceEvictedNotice,
} from '@/auth/devicePresence'

describe('devicePresence LRU cap & eviction helpers', () => {
  beforeEach(() => {
    const store = new Map<string, string>()
    vi.stubGlobal('sessionStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value) },
      removeItem: (key: string) => { store.delete(key) },
    })
  })

  it('uses per-product cap 5 and 14-day retention constants', () => {
    expect(MAX_DEVICES_PER_PRODUCT).toBe(5)
    expect(INACTIVE_DEVICE_RETENTION_DAYS).toBe(14)
  })

  it('parses normal registration payloads and marks current and active devices', () => {
    const nowIso = new Date().toISOString()
    const result = parseRegisterDevicePresenceResult({
      status: 'ok',
      evictedCount: 1,
      devices: [
        {
          device_id: 'tracker-current',
          product: 'tracker',
          device_name: 'Windows 电脑 · Chrome',
          device_type: 'computer',
          browser_name: 'Chrome',
          os_name: 'Windows',
          first_seen_at: nowIso,
          last_seen_at: nowIso,
        },
        {
          device_id: 'tracker-old',
          product: 'tracker',
          device_name: 'iPad · Safari',
          device_type: 'tablet',
          browser_name: 'Safari',
          os_name: 'iOS',
          first_seen_at: '2026-12-20T00:00:00.000Z',
          last_seen_at: '2026-12-20T00:00:00.000Z',
        },
      ],
    }, 'tracker-current')

    expect(result.status).toBe('ok')
    expect(result.evictedCount).toBe(1)
    expect(result.devices).toHaveLength(2)
    expect(result.devices[0]).toMatchObject({ current: true, active: true, product: 'tracker' })
    expect(result.devices[1]).toMatchObject({ current: false, active: false, product: 'tracker' })
  })

  it('parses evicted status without leaking stale device rows', () => {
    const result = parseRegisterDevicePresenceResult({
      status: 'evicted',
      evictedCount: 0,
      devices: [{ device_id: 'stale' }],
    }, 'tracker-current')

    expect(result).toEqual({ status: 'evicted', devices: [], evictedCount: 0 })
  })

  it('stores and consumes the eviction notice once', () => {
    writeDeviceEvictedNotice(TRACKER_DEVICE_EVICTED_MESSAGE)
    expect(consumeDeviceEvictedNotice()).toBe(TRACKER_DEVICE_EVICTED_MESSAGE)
    expect(consumeDeviceEvictedNotice()).toBe('')
  })

  it('clears notice storage safely when empty', () => {
    expect(consumeDeviceEvictedNotice()).toBe('')
  })

  it('parses LexiApp/1.0 User-Agent tokens for Android phone and tablet', () => {
    expect(describeCurrentDevice({
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 LexiApp/1.0 (Android; phone; Pixel 8)',
      isNative: true,
    })).toMatchObject({
      deviceName: 'Pixel 8',
      deviceType: 'phone',
      browserName: 'Lexi App',
      osName: 'Android',
    })

    expect(describeCurrentDevice({
      userAgent: 'Mozilla/5.0 (Linux; Android 14; redroid_x86_64) AppleWebKit/537.36 LexiApp/1.0 (Android; tablet; redroid_x86_64)',
      isNative: true,
    })).toMatchObject({
      deviceName: 'Android 平板模拟器',
      deviceType: 'tablet',
      browserName: 'Lexi App',
      osName: 'Android',
    })
  })
})
