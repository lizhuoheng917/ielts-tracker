import {
  installTrackerSyncTriggerLoop,
  TRACKER_SYNC_COALESCE_MS,
  type TrackerSyncEventTarget,
} from '@/sync/trackerSyncTriggers'

export const TRACKER_PHASE4B_SYNC_COALESCE_MS = TRACKER_SYNC_COALESCE_MS

export interface TrackerPhase4bSyncTriggerDependencies {
  flush: () => void
  canAttempt: () => boolean
  subscribeChanges: (listener: () => void) => () => void
  windowTarget: TrackerSyncEventTarget
  documentTarget: TrackerSyncEventTarget
  isOnline: () => boolean
  isVisible: () => boolean
  setTimer: (callback: () => void, delayMs: number) => number
  clearTimer: (timerId: number) => void
}

export function installTrackerPhase4bSyncTriggers(
  dependencies: TrackerPhase4bSyncTriggerDependencies,
): () => void {
  return installTrackerSyncTriggerLoop({
    flush: dependencies.flush,
    canAttempt: dependencies.canAttempt,
    subscribeChanges: dependencies.subscribeChanges,
    windowTarget: dependencies.windowTarget,
    documentTarget: dependencies.documentTarget,
    isOnline: dependencies.isOnline,
    isVisible: dependencies.isVisible,
    setTimer: dependencies.setTimer,
    clearTimer: dependencies.clearTimer,
    coalesceMs: TRACKER_PHASE4B_SYNC_COALESCE_MS,
  })
}
