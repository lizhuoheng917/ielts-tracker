import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import type { Settings } from '@/lib/types'
import { STORAGE_PREFIX, DEFAULT_SETTINGS } from '@/lib/constants'
import { isLocalDate, toLocalDate } from '@/lib/localDate'
import { useAchievementStore } from '@/stores/achievementStore'
import { useDailyCheckinStore } from '@/stores/dailyCheckinStore'
import { useStreakStore } from '@/stores/streakStore'
import { useWorkspaceBucketStore } from '@/features/workspace/workspaceBucketStore'
import { appendActivityLedgerEventsOrThrow } from '@/data/activityLedgerRuntime'
import { createActivityTransactionPlan } from '@/data/activityTransaction'
import { createDailyCheckinMutation } from '@/data/dailyCheckin'
import {
  createEntityCollectionPatch,
  LOCAL_MUTATION_JOURNAL_KEY,
  runLocalMutation,
} from '@/data/localMutationJournal'
import {
  CANONICAL_MUTATION_EPOCH_KEY,
  CANONICAL_MUTATION_LEASE_KEY,
} from '@/data/canonicalMutationCoordinator'
import {
  DEFAULT_DASHBOARD_CARD_ORDER,
  DEFAULT_DASHBOARD_CARD_VISIBILITY,
  moveDashboardCard,
  normalizeDashboardSettings,
  type DashboardCardId,
} from '@/features/dashboard/dashboardLayout'
import {
  MAX_COUNTDOWN_MILESTONES,
  createKaoyanWorkspaceConfig,
  createWorkspaceConfigFromPreset,
  normalizeWorkspaceConfig,
  type KaoyanTrackOptions,
  type OptionalModuleId,
  type ScoreScaleId,
  type WorkspaceConfig,
  type WorkspaceProfileId,
} from '@/features/workspace/workspaceConfig'
import type { PlanCategory, PracticeType } from '@/lib/types'

interface CompleteCheckinOptions {
  recordActivity?: boolean
}

interface SettingsStore extends Settings {
  setExamDate: (date: string) => void
  clearExamDate: () => void
  setShowExamCountdown: (show: boolean) => void
  setShowAiSuggestions: (show: boolean) => void
  setShowWordsDailySummary: (show: boolean) => void
  setDashboardCardVisibility: (cardId: DashboardCardId, show: boolean) => void
  moveDashboardCard: (cardId: DashboardCardId, direction: 'up' | 'down') => void
  resetDashboardCards: () => void
  applyWorkspacePreset: (profileId: WorkspaceProfileId) => void
  applyKaoyanTrack: (options: KaoyanTrackOptions) => void
  setWorkspaceSubtitle: (subtitle: string) => void
  setWorkspaceSubjectLabel: (key: PlanCategory, label: string) => void
  setWorkspaceSubjectScoreScale: (key: PracticeType, scale: ScoreScaleId) => void
  setWorkspaceModuleEnabled: (moduleId: OptionalModuleId, enabled: boolean) => void
  setPrimaryGoalTitle: (title: string) => void
  addCountdownMilestone: (input: { title: string; date: string }) => void
  removeCountdownMilestone: (id: string) => void
  resetWorkspaceConfig: () => void
  setTheme: (theme: 'light' | 'dark' | 'system') => void
  toggleTheme: () => void
  checkIn: () => boolean // 返回是否打卡成功（false = 今天已打过卡）
  completeDailyCheckin: (date: string, options?: CompleteCheckinOptions) => boolean
  isCheckedInToday: () => boolean
  clearAllData: () => void
}

export const useSettingsStore = create<SettingsStore>()(
  persist(
    (set, get) => ({
      ...DEFAULT_SETTINGS,
      setExamDate: (date) => set({ examDate: date }),
      clearExamDate: () => set((state) => ({ ...state, examDate: undefined })),
      setShowExamCountdown: (show) => set((state) => ({
        showExamCountdown: show,
        dashboardCardVisibility: {
          ...state.dashboardCardVisibility,
          'exam-countdown': show,
        },
      })),
      setShowAiSuggestions: (show) => set((state) => ({
        showAiSuggestions: show,
        dashboardCardVisibility: {
          ...state.dashboardCardVisibility,
          'ai-suggestions': show,
        },
      })),
      setShowWordsDailySummary: (show) => set((state) => ({
        showWordsDailySummary: show,
        dashboardCardVisibility: {
          ...state.dashboardCardVisibility,
          'words-summary': show,
        },
      })),
      setDashboardCardVisibility: (cardId, show) => set((state) => ({
        showExamCountdown: cardId === 'exam-countdown' ? show : state.showExamCountdown,
        showAiSuggestions: cardId === 'ai-suggestions' ? show : state.showAiSuggestions,
        showWordsDailySummary: cardId === 'words-summary' ? show : state.showWordsDailySummary,
        dashboardCardVisibility: {
          ...state.dashboardCardVisibility,
          [cardId]: show,
        },
      })),
      moveDashboardCard: (cardId, direction) => set((state) => ({
        dashboardCardOrder: moveDashboardCard(state.dashboardCardOrder, cardId, direction),
      })),
      resetDashboardCards: () => set({
        showExamCountdown: true,
        showAiSuggestions: true,
        showWordsDailySummary: true,
        dashboardCardOrder: [...DEFAULT_DASHBOARD_CARD_ORDER],
        dashboardCardVisibility: { ...DEFAULT_DASHBOARD_CARD_VISIBILITY },
      }),
      applyWorkspacePreset: (profileId) => set((state) => {
        const nextConfig = {
          ...createWorkspaceConfigFromPreset(profileId),
          milestones: state.workspaceConfig.milestones,
        }
        return {
          workspaceConfig: nextConfig,
          showWordsDailySummary: nextConfig.enabledModules.words,
          dashboardCardVisibility: {
            ...state.dashboardCardVisibility,
            'words-summary': nextConfig.enabledModules.words,
          },
        }
      }),
      applyKaoyanTrack: (options) => set((state) => {
        const nextConfig = {
          ...createKaoyanWorkspaceConfig(options),
          milestones: state.workspaceConfig.milestones,
        }
        return {
          workspaceConfig: nextConfig,
          showWordsDailySummary: nextConfig.enabledModules.words,
          dashboardCardVisibility: {
            ...state.dashboardCardVisibility,
            'words-summary': nextConfig.enabledModules.words,
          },
        }
      }),
      setWorkspaceSubtitle: (subtitle) => set((state) => ({
        workspaceConfig: normalizeWorkspaceConfig({
          ...state.workspaceConfig,
          subtitle,
        }),
      })),
      setWorkspaceSubjectLabel: (key, label) => set((state) => ({
        workspaceConfig: {
          ...state.workspaceConfig,
          subjectLabels: {
            ...state.workspaceConfig.subjectLabels,
            [key]: label.trim().slice(0, 16) || createWorkspaceConfigFromPreset(state.workspaceConfig.profileId).subjectLabels[key],
          },
        },
      })),
      setWorkspaceSubjectScoreScale: (key, scale) => set((state) => ({
        workspaceConfig: {
          ...state.workspaceConfig,
          subjectScoreScales: {
            ...state.workspaceConfig.subjectScoreScales,
            [key]: scale,
          },
        },
      })),
      setWorkspaceModuleEnabled: (moduleId, enabled) => set((state) => {
        const nextConfig: WorkspaceConfig = {
          ...state.workspaceConfig,
          enabledModules: {
            ...state.workspaceConfig.enabledModules,
            [moduleId]: enabled,
          },
        }
        if (moduleId === 'words') {
          return {
            workspaceConfig: nextConfig,
            showWordsDailySummary: enabled,
            dashboardCardVisibility: {
              ...state.dashboardCardVisibility,
              'words-summary': enabled,
            },
          }
        }
        return { workspaceConfig: nextConfig }
      }),
      setPrimaryGoalTitle: (title) => set((state) => ({
        workspaceConfig: {
          ...state.workspaceConfig,
          primaryGoalTitle: title.trim().slice(0, 24)
            || createWorkspaceConfigFromPreset(state.workspaceConfig.profileId).primaryGoalTitle,
        },
      })),
      addCountdownMilestone: (input) => set((state) => {
        const title = input.title.trim().slice(0, 24)
        const date = input.date.trim()
        if (
          !title
          || !isLocalDate(date)
          || state.workspaceConfig.milestones.length >= MAX_COUNTDOWN_MILESTONES
        ) {
          return state
        }
        return {
          workspaceConfig: {
            ...state.workspaceConfig,
            milestones: [
              ...state.workspaceConfig.milestones,
              { id: crypto.randomUUID(), title, date },
            ],
          },
        }
      }),
      removeCountdownMilestone: (id) => set((state) => ({
        workspaceConfig: {
          ...state.workspaceConfig,
          milestones: state.workspaceConfig.milestones.filter((item) => item.id !== id),
        },
      })),
      resetWorkspaceConfig: () => set((state) => {
        const nextConfig = createWorkspaceConfigFromPreset('ielts')
        return {
          workspaceConfig: nextConfig,
          showWordsDailySummary: nextConfig.enabledModules.words,
          dashboardCardVisibility: {
            ...state.dashboardCardVisibility,
            'words-summary': nextConfig.enabledModules.words,
          },
        }
      }),
      setTheme: (theme) => set({ theme }),
      toggleTheme: () => set((state) => ({ theme: state.theme === 'light' ? 'dark' : 'light' })),
      checkIn: () => {
        const today = toLocalDate()
        return get().completeDailyCheckin(today)
      },
      completeDailyCheckin: (date, options = {}) => {
        const dailyCheckins = useDailyCheckinStore.getState()
        if (dailyCheckins.hasAward(date)) {
          return false
        }

        const recordActivity = options.recordActivity !== false
        const occurredAt = new Date().toISOString()
        const streak = useStreakStore.getState()
        const checkin = createDailyCheckinMutation({
          date,
          occurredAt,
          streak,
          recordActivity,
          source: 'manual',
        })
        const achievements = useAchievementStore.getState()
        const plan = createActivityTransactionPlan({
          action: 'settings.checkin',
          domainPatches: [createEntityCollectionPatch({
            storage: localStorage,
            storageKey: `${STORAGE_PREFIX}:dailyCheckins`,
            collection: 'awards',
            changes: [{
              id: checkin.award.id,
              before: null,
              beforeIndex: dailyCheckins.awards.length,
              expectedAfter: checkin.award,
            }],
          })],
          events: [checkin.event],
          achievements,
          streak,
          lastCheckinDate: get().lastCheckinDate,
          createdAt: occurredAt,
        })
        const result = runLocalMutation(
          plan.transaction,
          () => {
            useDailyCheckinStore.setState({
              awards: [...dailyCheckins.awards, checkin.award]
                .sort((left, right) => left.date.localeCompare(right.date)),
            })
            useAchievementStore.setState(plan.projectionAfter.achievements)
            useStreakStore.setState(plan.projectionAfter.streak)
            set({ lastCheckinDate: plan.projectionAfter.lastCheckinDate })
          },
          () => {
            appendActivityLedgerEventsOrThrow(plan.ledgerEvents)
          },
        )
        if ((!result.ok || result.error) && typeof window !== 'undefined') {
          window.setTimeout(() => window.location.reload(), 0)
        }
        if (!result.ok) return false

        achievements.unlockBadge('first-checkin')
        if (plan.projectionAfter.streak.longestStreak >= 7) achievements.unlockBadge('streak-7')
        if (plan.projectionAfter.streak.longestStreak >= 30) achievements.unlockBadge('streak-30')

        return true
      },
      isCheckedInToday: () => {
        const today = toLocalDate()
        return get().lastCheckinDate === today
      },
      clearAllData: () => {
        const prefix = STORAGE_PREFIX
        const keysToRemove: string[] = []
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i)
          if (
            key?.startsWith(prefix)
            && key !== LOCAL_MUTATION_JOURNAL_KEY
            && key !== CANONICAL_MUTATION_LEASE_KEY
            && key !== CANONICAL_MUTATION_EPOCH_KEY
          ) {
            keysToRemove.push(key)
          }
        }
        keysToRemove.forEach((key) => localStorage.removeItem(key))
        useWorkspaceBucketStore.getState().clearBuckets()
      },
    }),
    {
      name: `${STORAGE_PREFIX}:settings`,
      storage: createJSONStorage(() => localStorage),
      merge: (persistedState, currentState) => {
        const persisted = persistedState && typeof persistedState === 'object'
          ? persistedState as Partial<SettingsStore>
          : {}
        const legacyVisibility = {
          'words-summary': persisted.showWordsDailySummary ?? currentState.showWordsDailySummary,
          'exam-countdown': persisted.showExamCountdown ?? currentState.showExamCountdown,
          'ai-suggestions': persisted.showAiSuggestions ?? currentState.showAiSuggestions,
        }
        const dashboardSettings = normalizeDashboardSettings({
          order: persisted.dashboardCardOrder,
          visibility: persisted.dashboardCardVisibility,
          legacyVisibility,
        })

        const workspaceConfig = normalizeWorkspaceConfig(persisted.workspaceConfig)

        return {
          ...currentState,
          ...persisted,
          showWordsDailySummary: dashboardSettings.visibility['words-summary'],
          showExamCountdown: dashboardSettings.visibility['exam-countdown'],
          showAiSuggestions: dashboardSettings.visibility['ai-suggestions'],
          dashboardCardOrder: dashboardSettings.order,
          dashboardCardVisibility: dashboardSettings.visibility,
          workspaceConfig,
        }
      },
    }
  )
)
