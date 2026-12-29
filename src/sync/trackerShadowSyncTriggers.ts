import {
  installTrackerSyncTriggerLoop,
  TRACKER_SYNC_COALESCE_MS,
  type TrackerSyncEventTarget,
} from '@/sync/trackerSyncTriggers'

export const TRACKER_SHADOW_SYNC_COALESCE_MS = TRACKER_SYNC_COALESCE_MS

export interface TrackerShadowSyncTriggerDependencies {
  flush: (examDate: string | undefined) => void
  canAttempt: () => boolean
  getExamDate: () => string | undefined
  subscribeExamDate: (listener: () => void) => () => void
  windowTarget: TrackerSyncEventTarget
  documentTarget: TrackerSyncEventTarget
  isOnline: () => boolean
  isVisible: () => boolean
  setTimer: (callback: () => void, delayMs: number) => number
  clearTimer: (timerId: number) => void
}

export function installTrackerShadowSyncTriggers(
  dependencies: TrackerShadowSyncTriggerDependencies,
): () => void {
  return installTrackerSyncTriggerLoop({
    flush: () => dependencies.flush(dependencies.getExamDate()),
    canAttempt: dependencies.canAttempt,
    subscribeChanges: dependencies.subscribeExamDate,
    windowTarget: dependencies.windowTarget,
    documentTarget: dependencies.documentTarget,
    isOnline: dependencies.isOnline,
    isVisible: dependencies.isVisible,
    setTimer: dependencies.setTimer,
    clearTimer: dependencies.clearTimer,
    coalesceMs: TRACKER_SHADOW_SYNC_COALESCE_MS,
  })
}
