import { registerPlugin } from '@capacitor/core'

import { isNativeApp } from '@/lib/nativeRuntime'
import { showWebNotification } from '@/lib/webNotifications'

interface AiKeepAlivePluginInterface {
  start(options: { label: string }): Promise<{ started: boolean }>
  stop(): Promise<{ stopped: boolean }>
  notifyCompleted(options: { label: string; route?: string }): Promise<{ posted: boolean; reason: string }>
}

const AiKeepAlive = registerPlugin<AiKeepAlivePluginInterface>('AiKeepAlive')

let activeCount = 0
let wakeLockSentinel: WakeLockSentinel | null = null

async function acquireWebWakeLock(): Promise<void> {
  if (typeof navigator === 'undefined') return
  const wakeLock = navigator.wakeLock
  if (!wakeLock || typeof wakeLock.request !== 'function') return
  if (wakeLockSentinel && !wakeLockSentinel.released) return
  try {
    wakeLockSentinel = await wakeLock.request('screen')
  } catch {
    // WakeLock may be unavailable or denied (e.g. background tab or low battery); ignore gracefully.
  }
}

async function releaseWebWakeLock(): Promise<void> {
  if (!wakeLockSentinel) return
  const sentinel = wakeLockSentinel
  wakeLockSentinel = null
  try {
    if (!sentinel.released) {
      await sentinel.release()
    }
  } catch {
    // Ignore wakeLock release errors.
  }
}

/**
 * Reference-counted keep-alive for long-running AI requests (e.g. deep writing feedback).
 * On Android native, starts a low-priority `shortService` foreground notification.
 * On Web/PWA, acquires a best-effort Screen Wake Lock while requests are active.
 */
export function acquireAiKeepAlive(label: string): void {
  activeCount += 1
  if (activeCount !== 1) return

  if (isNativeApp()) {
    void AiKeepAlive.start({ label: label.trim() || 'AI 分析' }).catch(() => undefined)
    return
  }
  void acquireWebWakeLock()
}

export function releaseAiKeepAlive(): void {
  if (activeCount <= 0) return
  activeCount -= 1
  if (activeCount !== 0) return

  if (isNativeApp()) {
    void AiKeepAlive.stop().catch(() => undefined)
    return
  }
  void releaseWebWakeLock()
}

/**
 * When a long AI run finishes while the app/tab is backgrounded, notify the user
 * via OS notification so they know the result is ready.
 */
export function notifyAiCompletedInBackground(label: string, route = 'home'): void {
  if (typeof document === 'undefined' || document.visibilityState !== 'hidden') return
  const safeLabel = label.trim() || 'AI 分析'

  if (isNativeApp()) {
    void AiKeepAlive.notifyCompleted({ label: safeLabel, route }).catch(() => undefined)
    return
  }

  void showWebNotification({
    title: 'Lexi AI 生成完成',
    body: `「${safeLabel}」已生成，点击返回查看结果。`,
    tag: 'lexi-ai-completed',
    route: route.startsWith('/plans') ? 'study' : route.startsWith('/words') ? 'words' : 'home',
  })
}
