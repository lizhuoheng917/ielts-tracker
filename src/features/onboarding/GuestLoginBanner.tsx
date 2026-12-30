import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Cloud, X } from 'lucide-react'

import { useAuth } from '@/auth/authContext'
import { Button } from '@/components/ui/button'
import { useTrackerOnboarding } from '@/features/onboarding/onboardingContext'
import {
  hasExistingTrackerLearningData,
  shouldShowGuestLoginBanner,
  summarizeLocalGuestData,
} from '@/features/onboarding/trackerOnboarding'
import { useDiaryStore } from '@/stores/diaryStore'
import { usePlanStore } from '@/stores/planStore'
import { usePracticeStore } from '@/stores/practiceStore'
import { useSettingsStore } from '@/stores/settingsStore'
import { useTimerStore } from '@/stores/timerStore'
import { useWordStore } from '@/stores/wordStore'
import { useWritingReportStore } from '@/stores/writingReportStore'

export function GuestLoginBanner() {
  const navigate = useNavigate()
  const { status, guestMode } = useAuth()
  const { guestBannerDismissed, dismissGuestBanner } = useTrackerOnboarding()
  const examDate = useSettingsStore((state) => state.examDate)
  const lastCheckinDate = useSettingsStore((state) => state.lastCheckinDate)
  const planCount = usePlanStore((state) => state.plans.length)
  const timerRecordCount = useTimerStore((state) => state.records.length)
  const practiceRecordCount = usePracticeStore((state) => state.records.length)
  const writingReportCount = useWritingReportStore((state) => state.reports.length)
  const wordRecordCount = useWordStore((state) => state.records.length)
  const diaryCount = useDiaryStore((state) => state.entries.length)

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
  const visible = shouldShowGuestLoginBanner({
    authStatus: status,
    guestMode,
    hasExistingData,
    dismissed: guestBannerDismissed,
  })

  if (!visible) return null

  const summary = summarizeLocalGuestData(counts)

  return (
    <div
      role="status"
      data-testid="guest-login-banner"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-primary/[0.045] px-4 py-3"
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
          <Cloud className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">
            本机已有 {summary.totalCount > 0 ? `${summary.totalCount} 条` : ''}学习记录，尚未登录同步
          </p>
          <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
            登录 Lexi 账号后可一键认领本机记录、开启多端同步并解锁内置 AI 功能。
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 pl-11 sm:pl-0">
        <Button type="button" size="sm" onClick={() => navigate('/login?returnTo=/')}>
          登录同步
          <ArrowRight aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={dismissGuestBanner}
          aria-label="关闭本机登录提示"
          className="text-muted-foreground"
        >
          <X className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </div>
  )
}
