import { toLocalDate } from '@/lib/localDate'
import type { PlanSortOrder, PlanStatusFilter } from '@/lib/planView'
import { getSubjectVisual } from '@/lib/subjectVisuals'

export const FREQUENCY_LABELS: Record<string, string> = {
  once: '单次任务',
  daily: '每日',
  weekly: '每周',
  custom: '自定义',
}

export const PLAN_CATEGORY_LABELS: Record<string, string> = {
  reading: '阅读',
  listening: '听力',
  writing: '写作',
  speaking: '口语',
  vocabulary: '词汇',
  general: '综合',
}

export const WEEKDAY_OPTIONS = [
  { value: 1, label: '一' },
  { value: 2, label: '二' },
  { value: 3, label: '三' },
  { value: 4, label: '四' },
  { value: 5, label: '五' },
  { value: 6, label: '六' },
  { value: 0, label: '日' },
]

export const STATUS_LABELS: Record<PlanStatusFilter, string> = {
  all: '全部状态',
  active: '使用中',
  paused: '已暂停',
}

export const SORT_LABELS: Record<PlanSortOrder, string> = {
  newest: '创建时间：从新到旧',
  oldest: '创建时间：从旧到新',
  'title-asc': '计划名称：升序',
  'time-asc': '完成时间：从早到晚',
}

export function getCategoryLabel(category: string): string {
  return PLAN_CATEGORY_LABELS[category] ?? category
}

export function getCategoryBadgeClass(category: string): string {
  if (category === 'vocabulary') {
    return 'border-primary/25 bg-primary/10 text-primary'
  }
  return getSubjectVisual(category).badgeClass
}

export type FormPlanFrequency = 'once' | 'daily' | 'weekly' | 'custom'

export function getTodayStr(): string {
  return toLocalDate()
}
