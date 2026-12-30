import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  appRoutes,
  getPageTitle,
  isRouteActive,
  scheduleIdleRoutePreload,
  type AppRoute,
} from './navigation'

function createMockRoutes() {
  const order: string[] = []
  const routes: AppRoute[] = appRoutes.map((route) => ({
    ...route,
    preload: vi.fn(async () => {
      order.push(route.id)
      if (route.id === 'plans') {
        throw new Error('offline chunk error')
      }
      return { default: () => null }
    }),
  }))
  return { order, routes }
}

describe('scheduleIdleRoutePreload', () => {
  const originalWindow = globalThis.window
  const originalNavigator = globalThis.navigator

  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true })
    Object.defineProperty(globalThis, 'navigator', { value: originalNavigator, configurable: true })
  })

  function mockEnvironment(opts?: { onLine?: boolean; saveData?: boolean }) {
    const callbacks: Array<{ id: number; cb: () => void }> = []
    let nextId = 1
    const cancelIdleCallback = vi.fn((id: number) => {
      const idx = callbacks.findIndex((item) => item.id === id)
      if (idx >= 0) callbacks.splice(idx, 1)
    })
    const requestIdleCallback = vi.fn((cb: () => void) => {
      const id = nextId++
      callbacks.push({ id, cb })
      return id
    })
    Object.defineProperty(globalThis, 'window', {
      value: {
        requestIdleCallback,
        cancelIdleCallback,
        setTimeout: globalThis.setTimeout,
        clearTimeout: globalThis.clearTimeout,
      },
      configurable: true,
    })
    Object.defineProperty(globalThis, 'navigator', {
      value: {
        onLine: opts?.onLine ?? true,
        connection: opts?.saveData ? { saveData: true } : undefined,
      },
      configurable: true,
    })
    return { callbacks, requestIdleCallback, cancelIdleCallback }
  }

  it('skips preloading when offline or saveData is enabled', () => {
    const offlineEnv = mockEnvironment({ onLine: false })
    const { routes } = createMockRoutes()
    scheduleIdleRoutePreload('/', routes)
    expect(offlineEnv.requestIdleCallback).not.toHaveBeenCalled()

    const saveDataEnv = mockEnvironment({ onLine: true, saveData: true })
    scheduleIdleRoutePreload('/', routes)
    expect(saveDataEnv.requestIdleCallback).not.toHaveBeenCalled()
  })

  it('cancels pending scheduled preload on cleanup', () => {
    const env = mockEnvironment()
    const { routes, order } = createMockRoutes()
    const cleanup = scheduleIdleRoutePreload('/', routes)

    expect(env.callbacks).toHaveLength(1)
    cleanup()
    expect(env.cancelIdleCallback).toHaveBeenCalledTimes(1)
    expect(order).toEqual([])
  })

  it('preloads wave 1 then wave 2 in priority order, skipping active route and swallowing errors', async () => {
    const env = mockEnvironment()
    const { routes, order } = createMockRoutes()

    scheduleIdleRoutePreload('/', routes)

    expect(env.callbacks).toHaveLength(1)
    env.callbacks.shift()!.cb()
    await Promise.resolve()

    expect(order).toEqual(['practice', 'plans', 'words'])
    expect(env.callbacks).toHaveLength(1)

    env.callbacks.shift()!.cb()
    await Promise.resolve()

    expect(order).toEqual([
      'practice',
      'plans',
      'words',
      'review',
      'exam',
      'diary',
      'achievements',
      'settings',
    ])
  })
})

describe('writing feedback nested route', () => {
  it('keeps the exam route active and resolves the nested page title', () => {
    const examRoute = appRoutes.find((route) => route.id === 'exam')
    expect(examRoute).toBeDefined()
    expect(isRouteActive('/exam/writing', examRoute!)).toBe(true)
    expect(getPageTitle('/exam/writing')).toBe('AI 写作批改')
    expect(getPageTitle('/exam/writing/')).toBe('AI 写作批改')
    expect(getPageTitle('/exam')).toBe('模考记录')
  })
})
