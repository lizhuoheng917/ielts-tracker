import { describe, expect, it } from 'vitest'

import {
  getTrackerChecklistState,
  hasExistingTrackerLearningData,
  readBooleanFlag,
  resolveWorkspaceModalPriority,
  shouldAutoPromptDataBinding,
  shouldShowFirstRunTrackerOnboarding,
  shouldShowGuestLoginBanner,
  summarizeLocalGuestData,
  TRACKER_ONBOARDING_SEEN_KEY,
  writeBooleanFlag,
  type TrackerLocalActivityCounts,
} from './trackerOnboarding'

class MemoryStorage implements Storage {
  private map = new Map<string, string>()

  get length() {
    return this.map.size
  }

  clear() {
    this.map.clear()
  }

  getItem(key: string) {
    return this.map.get(key) ?? null
  }

  key(index: number) {
    return Array.from(this.map.keys())[index] ?? null
  }

  removeItem(key: string) {
    this.map.delete(key)
  }

  setItem(key: string, value: string) {
    this.map.set(key, String(value))
  }
}

const emptyCounts: TrackerLocalActivityCounts = {
  planCount: 0,
  timerRecordCount: 0,
  practiceRecordCount: 0,
  writingReportCount: 0,
  wordRecordCount: 0,
  diaryCount: 0,
  hasExamDate: false,
  hasCheckin: false,
}

describe('trackerOnboarding', () => {
  it('detects existing learning data and summarizes only non-zero guest categories', () => {
    expect(hasExistingTrackerLearningData(emptyCounts)).toBe(false)
    expect(hasExistingTrackerLearningData({ ...emptyCounts, hasExamDate: true })).toBe(false)
    expect(hasExistingTrackerLearningData({ ...emptyCounts, hasCheckin: true })).toBe(true)
    expect(hasExistingTrackerLearningData({ ...emptyCounts, writingReportCount: 1 })).toBe(true)

    const summary = summarizeLocalGuestData({
      ...emptyCounts,
      planCount: 2,
      timerRecordCount: 1,
      writingReportCount: 3,
    })
    expect(summary.totalCount).toBe(6)
    expect(summary.items).toEqual([
      { key: 'plans', label: '学习计划', count: 2, unit: '条' },
      { key: 'timer', label: '专注练习', count: 1, unit: '次' },
      { key: 'writing', label: 'AI 写作批改', count: 3, unit: '篇' },
    ])
  })

  it('controls first-run onboarding eligibility for new, guest, existing, and seen users', () => {
    expect(shouldShowFirstRunTrackerOnboarding({
      appAccessible: true,
      onboardingSeen: false,
      hasExistingData: false,
    })).toBe(true)
    expect(shouldShowFirstRunTrackerOnboarding({
      appAccessible: false,
      onboardingSeen: false,
      hasExistingData: false,
    })).toBe(false)
    expect(shouldShowFirstRunTrackerOnboarding({
      appAccessible: true,
      onboardingSeen: true,
      hasExistingData: false,
    })).toBe(false)
    expect(shouldShowFirstRunTrackerOnboarding({
      appAccessible: true,
      onboardingSeen: false,
      hasExistingData: true,
    })).toBe(false)
  })

  it('enforces non-stacking modal priority and transitions from data binding to onboarding', () => {
    expect(shouldAutoPromptDataBinding({
      authStatus: 'signed-in',
      bindingStatus: 'unbound',
      deferredInSession: false,
    })).toBe(true)
    expect(shouldAutoPromptDataBinding({
      authStatus: 'signed-in',
      bindingStatus: 'bound',
      deferredInSession: false,
    })).toBe(false)
    expect(shouldAutoPromptDataBinding({
      authStatus: 'signed-in',
      bindingStatus: 'unbound',
      deferredInSession: true,
    })).toBe(false)
    expect(shouldAutoPromptDataBinding({
      authStatus: 'signed-out',
      bindingStatus: 'unbound',
      deferredInSession: false,
    })).toBe(false)

    expect(resolveWorkspaceModalPriority({
      showDataBindingPrompt: true,
      showFirstRunOnboarding: true,
      manualReplayOpen: true,
    })).toBe('manual-onboarding')
    expect(resolveWorkspaceModalPriority({
      showDataBindingPrompt: true,
      showFirstRunOnboarding: true,
      manualReplayOpen: false,
    })).toBe('data-binding')
    expect(resolveWorkspaceModalPriority({
      showDataBindingPrompt: false,
      showFirstRunOnboarding: true,
      manualReplayOpen: false,
    })).toBe('first-run-onboarding')
    expect(resolveWorkspaceModalPriority({
      showDataBindingPrompt: false,
      showFirstRunOnboarding: false,
      manualReplayOpen: false,
    })).toBe('none')
  })

  it('tracks 3-step checklist progression and auto-hides when completed or dismissed', () => {
    const initial = getTrackerChecklistState({
      hasExamDate: false,
      planCount: 0,
      timerRecordCount: 0,
      practiceRecordCount: 0,
      writingReportCount: 0,
      dismissed: false,
    })
    expect(initial.visible).toBe(true)
    expect(initial.completedCount).toBe(0)
    expect(initial.nextStepIndex).toBe(0)
    expect(initial.steps[0].active).toBe(true)

    const withDateAndPlan = getTrackerChecklistState({
      hasExamDate: true,
      planCount: 1,
      timerRecordCount: 0,
      practiceRecordCount: 0,
      writingReportCount: 0,
      dismissed: false,
    })
    expect(withDateAndPlan.visible).toBe(true)
    expect(withDateAndPlan.completedCount).toBe(2)
    expect(withDateAndPlan.nextStepIndex).toBe(2)
    expect(withDateAndPlan.steps[2].active).toBe(true)

    const completedByWriting = getTrackerChecklistState({
      hasExamDate: true,
      planCount: 1,
      timerRecordCount: 0,
      practiceRecordCount: 0,
      writingReportCount: 1,
      dismissed: false,
    })
    expect(completedByWriting.allDone).toBe(true)
    expect(completedByWriting.visible).toBe(false)

    const dismissed = getTrackerChecklistState({
      hasExamDate: false,
      planCount: 0,
      timerRecordCount: 0,
      practiceRecordCount: 0,
      writingReportCount: 0,
      dismissed: true,
    })
    expect(dismissed.visible).toBe(false)
  })

  it('shows the guest login banner only when guest mode has local records and is not dismissed', () => {
    expect(shouldShowGuestLoginBanner({
      authStatus: 'signed-out',
      guestMode: true,
      hasExistingData: false,
      dismissed: false,
    })).toBe(false)
    expect(shouldShowGuestLoginBanner({
      authStatus: 'signed-out',
      guestMode: true,
      hasExistingData: true,
      dismissed: false,
    })).toBe(true)
    expect(shouldShowGuestLoginBanner({
      authStatus: 'signed-out',
      guestMode: true,
      hasExistingData: true,
      dismissed: true,
    })).toBe(false)
    expect(shouldShowGuestLoginBanner({
      authStatus: 'signed-in',
      guestMode: true,
      hasExistingData: true,
      dismissed: false,
    })).toBe(false)
  })

  it('reads and writes boolean flags safely', () => {
    const storage = new MemoryStorage()
    expect(readBooleanFlag(TRACKER_ONBOARDING_SEEN_KEY, storage)).toBe(false)
    writeBooleanFlag(TRACKER_ONBOARDING_SEEN_KEY, true, storage)
    expect(readBooleanFlag(TRACKER_ONBOARDING_SEEN_KEY, storage)).toBe(true)
    writeBooleanFlag(TRACKER_ONBOARDING_SEEN_KEY, false, storage)
    expect(readBooleanFlag(TRACKER_ONBOARDING_SEEN_KEY, storage)).toBe(false)
  })
})
