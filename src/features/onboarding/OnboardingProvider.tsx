import { useCallback, useMemo, useState, type ReactNode } from 'react'

import { useAuth } from '@/auth/authContext'
import { DataBindingClaimModal } from '@/features/onboarding/DataBindingClaimModal'
import { TrackerOnboardingContext } from '@/features/onboarding/onboardingContext'
import { TrackerOnboardingModal } from '@/features/onboarding/TrackerOnboardingModal'
import {
  hasExistingTrackerLearningData,
  readBooleanFlag,
  resolveWorkspaceModalPriority,
  shouldAutoPromptDataBinding,
  shouldShowFirstRunTrackerOnboarding,
  summarizeLocalGuestData,
  TRACKER_CHECKLIST_DISMISSED_KEY,
  TRACKER_GUEST_BANNER_DISMISSED_KEY,
  TRACKER_ONBOARDING_SEEN_KEY,
  writeBooleanFlag,
} from '@/features/onboarding/trackerOnboarding'
import { useDiaryStore } from '@/stores/diaryStore'
import { usePlanStore } from '@/stores/planStore'
import { usePracticeStore } from '@/stores/practiceStore'
import { useSettingsStore } from '@/stores/settingsStore'
import { useTimerStore } from '@/stores/timerStore'
import { useWordStore } from '@/stores/wordStore'
import { useWritingReportStore } from '@/stores/writingReportStore'

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const { status, user, managedAiDataBinding, confirmManagedAiDataBinding } = useAuth()
  const examDate = useSettingsStore((state) => state.examDate)
  const lastCheckinDate = useSettingsStore((state) => state.lastCheckinDate)
  const planCount = usePlanStore((state) => state.plans.length)
  const timerRecordCount = useTimerStore((state) => state.records.length)
  const practiceRecordCount = usePracticeStore((state) => state.records.length)
  const writingReportCount = useWritingReportStore((state) => state.reports.length)
  const wordRecordCount = useWordStore((state) => state.records.length)
  const diaryCount = useDiaryStore((state) => state.entries.length)

  const [onboardingSeen, setOnboardingSeen] = useState(() => readBooleanFlag(TRACKER_ONBOARDING_SEEN_KEY))
  const [checklistDismissed, setChecklistDismissed] = useState(() => readBooleanFlag(TRACKER_CHECKLIST_DISMISSED_KEY))
  const [guestBannerDismissed, setGuestBannerDismissed] = useState(() => readBooleanFlag(TRACKER_GUEST_BANNER_DISMISSED_KEY))
  const [manualReplayOpen, setManualReplayOpen] = useState(false)
  const [deferredBindingUserId, setDeferredBindingUserId] = useState<string | null>(null)

  const counts = useMemo(
    () => ({
      planCount,
      timerRecordCount,
      practiceRecordCount,
      writingReportCount,
      wordRecordCount,
      diaryCount,
      hasExamDate: Boolean(examDate),
      hasCheckin: Boolean(lastCheckinDate),
    }),
    [
      diaryCount,
      examDate,
      lastCheckinDate,
      planCount,
      practiceRecordCount,
      timerRecordCount,
      wordRecordCount,
      writingReportCount,
    ],
  )

  const hasExistingData = hasExistingTrackerLearningData(counts)
  const guestSummary = useMemo(() => summarizeLocalGuestData(counts), [counts])
  const currentUserId = user?.id ?? null

  const showDataBindingPrompt = shouldAutoPromptDataBinding({
    authStatus: status,
    bindingStatus: managedAiDataBinding.status,
    deferredInSession: currentUserId !== null && deferredBindingUserId === currentUserId,
  })
  const showFirstRunOnboarding = shouldShowFirstRunTrackerOnboarding({
    appAccessible: true,
    onboardingSeen,
    hasExistingData,
  })

  const activeModal = resolveWorkspaceModalPriority({
    showDataBindingPrompt,
    showFirstRunOnboarding,
    manualReplayOpen,
  })

  const openOnboardingReplay = useCallback(() => {
    setManualReplayOpen(true)
  }, [])

  const dismissChecklist = useCallback(() => {
    writeBooleanFlag(TRACKER_CHECKLIST_DISMISSED_KEY, true)
    setChecklistDismissed(true)
  }, [])

  const dismissGuestBanner = useCallback(() => {
    writeBooleanFlag(TRACKER_GUEST_BANNER_DISMISSED_KEY, true)
    setGuestBannerDismissed(true)
  }, [])

  const markOnboardingSeen = useCallback(() => {
    writeBooleanFlag(TRACKER_ONBOARDING_SEEN_KEY, true)
    setOnboardingSeen(true)
  }, [])

  const handleOnboardingClose = useCallback(() => {
    if (manualReplayOpen) {
      setManualReplayOpen(false)
      return
    }
    markOnboardingSeen()
  }, [manualReplayOpen, markOnboardingSeen])

  const handleDeferBinding = useCallback(() => {
    if (currentUserId) setDeferredBindingUserId(currentUserId)
  }, [currentUserId])

  const contextValue = useMemo(
    () => ({
      openOnboardingReplay,
      checklistDismissed,
      dismissChecklist,
      guestBannerDismissed,
      dismissGuestBanner,
      hasActiveOnboardingModal: activeModal !== null,
    }),
    [
      activeModal,
      checklistDismissed,
      dismissChecklist,
      dismissGuestBanner,
      guestBannerDismissed,
      openOnboardingReplay,
    ],
  )

  return (
    <TrackerOnboardingContext.Provider value={contextValue}>
      {children}

      <DataBindingClaimModal
        open={activeModal === 'data-binding'}
        email={user?.email}
        summary={guestSummary}
        onConfirm={confirmManagedAiDataBinding}
        onDefer={handleDeferBinding}
      />

      <TrackerOnboardingModal
        open={activeModal === 'manual-onboarding' || activeModal === 'first-run-onboarding'}
        isReplay={activeModal === 'manual-onboarding'}
        onComplete={handleOnboardingClose}
        onDismiss={handleOnboardingClose}
      />
    </TrackerOnboardingContext.Provider>
  )
}
