export const TRACKER_SYNC_COALESCE_MS = 5_000

export interface TrackerSyncEventTarget {
  addEventListener(type: string, listener: () => void): void
  removeEventListener(type: string, listener: () => void): void
}

export interface TrackerSyncTriggerLoopDependencies {
  flush: () => void
  canAttempt: () => boolean
  subscribeChanges: (listener: () => void) => () => void
  windowTarget: TrackerSyncEventTarget
  documentTarget: TrackerSyncEventTarget
  isOnline: () => boolean
  isVisible: () => boolean
  setTimer: (callback: () => void, delayMs: number) => number
  clearTimer: (timerId: number) => void
  coalesceMs?: number
}

export function installTrackerSyncTriggerLoop(
  dependencies: TrackerSyncTriggerLoopDependencies,
): () => void {
  const coalesceMs = dependencies.coalesceMs ?? TRACKER_SYNC_COALESCE_MS
  let timer: number | null = null
  let active = true

  const flush = () => {
    if (!active) return
    if (!dependencies.isOnline()) return
    if (!dependencies.isVisible()) return
    if (!dependencies.canAttempt()) return
    dependencies.flush()
  }
  const schedule = () => {
    if (timer !== null) dependencies.clearTimer(timer)
    timer = dependencies.setTimer(() => {
      timer = null
      flush()
    }, coalesceMs)
  }
  const onVisible = () => {
    if (dependencies.isVisible()) flush()
  }
  const unsubscribe = dependencies.subscribeChanges(schedule)

  dependencies.windowTarget.addEventListener('focus', flush)
  dependencies.windowTarget.addEventListener('online', flush)
  dependencies.documentTarget.addEventListener('visibilitychange', onVisible)
  schedule()

  return () => {
    active = false
    if (timer !== null) dependencies.clearTimer(timer)
    unsubscribe()
    dependencies.windowTarget.removeEventListener('focus', flush)
    dependencies.windowTarget.removeEventListener('online', flush)
    dependencies.documentTarget.removeEventListener('visibilitychange', onVisible)
  }
}
