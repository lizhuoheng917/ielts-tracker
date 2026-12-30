import type { AuthStatus } from '@/auth/authContext'
import type { ManagedAiDataBindingState } from '@/auth/managedAiDataBinding'
import { STORAGE_PREFIX } from '@/lib/constants'

export const TRACKER_ONBOARDING_SEEN_KEY = `${STORAGE_PREFIX}:onboardingSeen:v1`
export const TRACKER_CHECKLIST_DISMISSED_KEY = `${STORAGE_PREFIX}:onboardingChecklistDismissed:v1`
export const TRACKER_GUEST_BANNER_DISMISSED_KEY = `${STORAGE_PREFIX}:guestLoginBannerDismissed:v1`

export interface TrackerLocalActivityCounts {
  planCount: number
  timerRecordCount: number
  practiceRecordCount: number
  writingReportCount: number
  wordRecordCount: number
  diaryCount: number
  hasExamDate: boolean
  hasCheckin: boolean
}

export interface GuestDataSummaryItem {
  key: 'plans' | 'timer' | 'practice' | 'writing' | 'words' | 'diary'
  label: string
  count: number
  unit: string
}

export interface GuestDataSummary {
  totalCount: number
  items: GuestDataSummaryItem[]
}

export type WorkspaceModalKind =
  | 'manual-onboarding'
  | 'data-binding'
  | 'first-run-onboarding'
  | 'none'

export type TrackerChecklistStepId = 'examDate' | 'firstPlan' | 'firstPractice'

export interface TrackerChecklistStep {
  id: TrackerChecklistStepId
  label: string
  description: string
  done: boolean
  active: boolean
}

export interface TrackerChecklistState {
  steps: TrackerChecklistStep[]
  completedCount: number
  totalCount: number
  nextStepIndex: number
  allDone: boolean
  visible: boolean
}

export function readBooleanFlag(
  key: string,
  storage: Storage | undefined = globalThis.localStorage,
): boolean {
  try {
    return storage?.getItem(key) === 'true'
  } catch {
    return false
  }
}

export function writeBooleanFlag(
  key: string,
  value: boolean,
  storage: Storage | undefined = globalThis.localStorage,
): void {
  try {
    if (value) storage?.setItem(key, 'true')
    else storage?.removeItem(key)
  } catch {
    // Onboarding flags are convenience state and must never block local learning.
  }
}

export function hasExistingTrackerLearningData(counts: TrackerLocalActivityCounts): boolean {
  return counts.planCount > 0
    || counts.timerRecordCount > 0
    || counts.practiceRecordCount > 0
    || counts.writingReportCount > 0
    || counts.wordRecordCount > 0
    || counts.diaryCount > 0
    || counts.hasCheckin
}

export function summarizeLocalGuestData(counts: TrackerLocalActivityCounts): GuestDataSummary {
  const candidates: GuestDataSummaryItem[] = [
    { key: 'plans', label: '学习计划', count: counts.planCount, unit: '条' },
    { key: 'timer', label: '专注练习', count: counts.timerRecordCount, unit: '次' },
    { key: 'practice', label: '模考记录', count: counts.practiceRecordCount, unit: '条' },
    { key: 'writing', label: 'AI 写作批改', count: counts.writingReportCount, unit: '篇' },
    { key: 'words', label: '词汇记录', count: counts.wordRecordCount, unit: '条' },
    { key: 'diary', label: '学习日记', count: counts.diaryCount, unit: '篇' },
  ]
  const items = candidates.filter((item) => item.count > 0)
  const totalCount = items.reduce((sum, item) => sum + item.count, 0)
  return { totalCount, items }
}

export function shouldShowFirstRunTrackerOnboarding({
  appAccessible,
  onboardingSeen,
  hasExistingData,
}: {
  appAccessible: boolean
  onboardingSeen: boolean
  hasExistingData: boolean
}): boolean {
  return appAccessible && !onboardingSeen && !hasExistingData
}

export function shouldAutoPromptDataBinding({
  authStatus,
  bindingStatus,
  deferredInSession,
}: {
  authStatus: AuthStatus
  bindingStatus: ManagedAiDataBindingState['status']
  deferredInSession: boolean
}): boolean {
  return authStatus === 'signed-in' && bindingStatus === 'unbound' && !deferredInSession
}

export function resolveWorkspaceModalPriority({
  showDataBindingPrompt,
  showFirstRunOnboarding,
  manualReplayOpen,
}: {
  showDataBindingPrompt: boolean
  showFirstRunOnboarding: boolean
  manualReplayOpen: boolean
}): WorkspaceModalKind {
  if (manualReplayOpen) return 'manual-onboarding'
  if (showDataBindingPrompt) return 'data-binding'
  if (showFirstRunOnboarding) return 'first-run-onboarding'
  return 'none'
}

export function getTrackerChecklistState({
  hasExamDate,
  planCount,
  timerRecordCount,
  practiceRecordCount,
  writingReportCount,
  dismissed,
}: {
  hasExamDate: boolean
  planCount: number
  timerRecordCount: number
  practiceRecordCount: number
  writingReportCount: number
  dismissed: boolean
}): TrackerChecklistState {
  const hasPlan = planCount > 0
  const hasFirstPractice = timerRecordCount > 0 || practiceRecordCount > 0 || writingReportCount > 0
  const flags = [hasExamDate, hasPlan, hasFirstPractice]
  const nextStepIndex = flags.findIndex((done) => !done)
  const completedCount = flags.filter(Boolean).length
  const allDone = completedCount === flags.length

  const steps: TrackerChecklistStep[] = [
    {
      id: 'examDate',
      label: '设定考试日期',
      description: '解锁首页倒计时与 90 天备考进度',
      done: hasExamDate,
      active: nextStepIndex === 0,
    },
    {
      id: 'firstPlan',
      label: '创建第一条学习计划',
      description: '手动安排任务，或试用 AI 生成计划草案',
      done: hasPlan,
      active: nextStepIndex === 1,
    },
    {
      id: 'firstPractice',
      label: '完成一次专注练习或写作批改',
      description: '记录首次计时练习、模考或 AI 写作批改',
      done: hasFirstPractice,
      active: nextStepIndex === 2,
    },
  ]

  return {
    steps,
    completedCount,
    totalCount: steps.length,
    nextStepIndex,
    allDone,
    visible: !dismissed && !allDone,
  }
}

export function shouldShowGuestLoginBanner({
  authStatus,
  guestMode,
  hasExistingData,
  dismissed,
}: {
  authStatus: AuthStatus
  guestMode: boolean
  hasExistingData: boolean
  dismissed: boolean
}): boolean {
  return authStatus === 'signed-out' && guestMode && hasExistingData && !dismissed
}
