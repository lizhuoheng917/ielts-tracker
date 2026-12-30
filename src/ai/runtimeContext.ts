import { useAchievementStore } from '@/stores/achievementStore'
import { useAIPrivacyStore } from '@/stores/aiPrivacyStore'
import { useDiaryStore } from '@/stores/diaryStore'
import { usePlanStore } from '@/stores/planStore'
import { usePracticeStore } from '@/stores/practiceStore'
import { useAiArtifactStore } from '@/stores/aiArtifactStore'
import { useSettingsStore } from '@/stores/settingsStore'
import { useStreakStore } from '@/stores/streakStore'
import { useTimerStore } from '@/stores/timerStore'
import { useWordStore } from '@/stores/wordStore'
import { useWorkspaceBucketStore } from '@/features/workspace/workspaceBucketStore'
import {
  filterPlanExecutionsByProfile,
  filterRecordsByProfile,
} from '@/features/workspace/workspaceBuckets'
import type { StatsRangeDays } from '@/lib/statsAnalytics'
import type { AiPurpose } from './contracts'
import { buildLearningContextSnapshot } from './learningContext'
import { listAiArtifactsForAccess } from './artifactRepository'
import { getRuntimeAiArtifactAccess } from './artifactAccessRuntime'

export interface CreateCurrentLearningContextOptions {
  purpose: AiPurpose
  rangeDays?: StatsRangeDays
  now?: Date
}

/** Reads every source after the user starts the request, never at page mount. */
export function createCurrentLearningContext(options: CreateCurrentLearningContextOptions) {
  const words = useWordStore.getState()
  const practice = usePracticeStore.getState()
  const timer = useTimerStore.getState()
  const plans = usePlanStore.getState()
  const diary = useDiaryStore.getState()
  const streak = useStreakStore.getState()
  const achievement = useAchievementStore.getState()
  const privacy = useAIPrivacyStore.getState()
  const aiArtifacts = privacy.includePriorAIArtifacts
    ? listAiArtifactsForAccess(
        useAiArtifactStore.getState().artifacts,
        getRuntimeAiArtifactAccess(),
        'learning_analysis',
      )
    : []
  const level = achievement.getCurrentLevel()
  const activeProfileId = useSettingsStore.getState().workspaceConfig.profileId
  const profileBuckets = useWorkspaceBucketStore.getState().buckets
  const profilePracticeRecords = filterRecordsByProfile(
    practice.records,
    'practice_record',
    activeProfileId,
    profileBuckets,
  )
  const profileTimerRecords = filterRecordsByProfile(
    timer.records,
    'timer_record',
    activeProfileId,
    profileBuckets,
  )
  const profilePlans = filterRecordsByProfile(
    plans.plans,
    'study_plan',
    activeProfileId,
    profileBuckets,
  )
  const profilePlanExecutions = filterPlanExecutionsByProfile(
    plans.executions,
    profilePlans,
  )

  return buildLearningContextSnapshot({
    wordRecords: words.records,
    practiceRecords: profilePracticeRecords,
    timerRecords: profileTimerRecords,
    plans: profilePlans,
    planExecutions: profilePlanExecutions,
    diaryEntries: diary.entries,
    aiArtifacts,
    streak: {
      currentStreak: streak.currentStreak,
      longestStreak: streak.longestStreak,
      heatmapData: streak.heatmapData,
    },
    achievement: {
      totalXP: achievement.totalXP,
      level: level.level,
      levelName: level.name,
    },
  }, {
    purpose: options.purpose,
    rangeDays: options.rangeDays ?? privacy.defaultRangeDays,
    privacy: {
      defaultRangeDays: privacy.defaultRangeDays,
      includeDiaryExcerpts: privacy.includeDiaryExcerpts,
      includePriorAIArtifacts: privacy.includePriorAIArtifacts,
    },
    now: options.now,
  })
}
