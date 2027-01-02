import { registerPlugin } from '@capacitor/core'
import { isNativeApp } from '@/lib/nativeRuntime'

interface FocusTimerPluginInterface {
  start(options: {
    mode: 'countdown' | 'stopwatch'
    subjectLabel: string
    baseWallMs: number
  }): Promise<{ started: boolean }>
  stop(): Promise<{ stopped: boolean }>
  notifyFinished(options: {
    subjectLabel: string
    durationMinutes: number
  }): Promise<{ posted: boolean; reason: string }>
}

const FocusTimer = registerPlugin<FocusTimerPluginInterface>('FocusTimer')

export function startNativeFocusTimerNotification(options: {
  mode: 'countdown' | 'stopwatch'
  subjectLabel: string
  remainingSeconds: number
  elapsedSeconds: number
  nowMs?: number
}): void {
  if (!isNativeApp()) return
  const nowMs = options.nowMs ?? Date.now()
  const baseWallMs = options.mode === 'countdown'
    ? nowMs + Math.max(0, options.remainingSeconds) * 1000
    : nowMs - Math.max(0, options.elapsedSeconds) * 1000
  void FocusTimer.start({
    mode: options.mode,
    subjectLabel: options.subjectLabel.trim() || '专注练习',
    baseWallMs,
  }).catch(() => undefined)
}

export function stopNativeFocusTimerNotification(): void {
  if (!isNativeApp()) return
  void FocusTimer.stop().catch(() => undefined)
}

export function notifyFocusTimerFinishedInBackground(
  subjectLabel: string,
  durationMinutes: number,
): void {
  if (!isNativeApp()) return
  if (typeof document !== 'undefined' && document.visibilityState === 'visible') return
  void FocusTimer.notifyFinished({
    subjectLabel: subjectLabel.trim() || '专注练习',
    durationMinutes: Math.max(0, Math.round(durationMinutes)),
  }).catch(() => undefined)
}
