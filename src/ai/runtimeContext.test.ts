import { beforeEach, describe, expect, it } from 'vitest'

import { createCurrentLearningContext } from './runtimeContext'
import { usePlanStore } from '@/stores/planStore'
import { usePracticeStore } from '@/stores/practiceStore'
import { useSettingsStore } from '@/stores/settingsStore'
import { useTimerStore } from '@/stores/timerStore'
import { useWorkspaceBucketStore } from '@/features/workspace/workspaceBucketStore'

describe('createCurrentLearningContext profile isolation', () => {
  const now = new Date('2026-12-30T12:00:00.000Z')

  beforeEach(() => {
    useWorkspaceBucketStore.getState().clearBuckets()
    useSettingsStore.getState().applyWorkspacePreset('kaoyan')
    usePracticeStore.setState({
      records: [
        {
          id: 'ielts-practice-1',
          type: 'reading',
          date: '2026-12-29',
          duration: 60,
          score: 8,
          topic: 'IELTS C18 Test 1',
          createdAt: '2026-12-29T00:00:00.000Z',
          updatedAt: '2026-12-29T00:00:00.000Z',
        },
        {
          id: 'kaoyan-practice-1',
          type: 'reading',
          date: '2026-12-30',
          duration: 90,
          score: 4.5,
          topic: '考研英语一 2024',
          createdAt: '2026-12-30T00:00:00.000Z',
          updatedAt: '2026-12-30T00:00:00.000Z',
        },
      ],
      mutationRevision: 0,
    })
    useTimerStore.setState({
      records: [
        {
          id: 'ielts-timer-1',
          subject: 'listening',
          date: '2026-12-29',
          duration: 1800,
          createdAt: '2026-12-29T00:00:00.000Z',
          updatedAt: '2026-12-29T00:00:00.000Z',
        },
        {
          id: 'kaoyan-timer-1',
          subject: 'writing',
          date: '2026-12-30',
          duration: 2400,
          createdAt: '2026-12-30T00:00:00.000Z',
          updatedAt: '2026-12-30T00:00:00.000Z',
        },
      ],
      mutationRevision: 0,
    })
    usePlanStore.setState({
      plans: [
        {
          id: 'ielts-plan-1',
          title: '雅思剑桥精听',
          category: 'listening',
          frequency: 'daily',
          isActive: true,
          createdAt: '2026-12-20T00:00:00.000Z',
          updatedAt: '2026-12-20T00:00:00.000Z',
        },
        {
          id: 'kaoyan-plan-1',
          title: '考研政治选择题',
          category: 'listening',
          frequency: 'daily',
          isActive: true,
          createdAt: '2026-12-20T00:00:00.000Z',
          updatedAt: '2026-12-20T00:00:00.000Z',
        },
      ],
      executions: [
        {
          id: 'exec-ielts',
          planId: 'ielts-plan-1',
          date: '2026-12-30',
          isCompleted: true,
          updatedAt: '2026-12-30T01:00:00.000Z',
        },
        {
          id: 'exec-kaoyan',
          planId: 'kaoyan-plan-1',
          date: '2026-12-30',
          isCompleted: true,
          updatedAt: '2026-12-30T02:00:00.000Z',
        },
      ],
      mutationRevision: 0,
    })

    const bucketStore = useWorkspaceBucketStore.getState()
    bucketStore.assignBucket('practice_record', 'kaoyan-practice-1', 'kaoyan')
    bucketStore.assignBucket('timer_record', 'kaoyan-timer-1', 'kaoyan')
    bucketStore.assignBucket('study_plan', 'kaoyan-plan-1', 'kaoyan')
  })

  it('excludes untagged/IELTS records, plans, and executions when active profile is kaoyan', () => {
    const snapshot = createCurrentLearningContext({
      purpose: 'learning_analysis',
      rangeDays: 30,
      now,
    })
    expect(snapshot.data.planProfile.totalPlans).toBe(1)
    expect(snapshot.data.planProfile.activePlans).toBe(1)
    expect(snapshot.data.recentPractice).toEqual([
      { date: '2026-12-30', type: 'reading', score: 4.5, durationMinutes: 90 },
    ])
    expect(snapshot.data.recentTimer).toEqual([
      { date: '2026-12-30', subject: 'writing', durationSeconds: 2400 },
    ])
    expect(snapshot.data.overview.practiceCount).toBe(1)
    expect(snapshot.data.overview.timerSessionCount).toBe(1)
    expect(snapshot.data.overview.completedPlanExecutionCount).toBe(1)
    expect(snapshot.data.overview.totalStudySeconds).toBe(90 * 60 + 2400)
  })
})
