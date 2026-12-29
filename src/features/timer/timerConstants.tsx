import type { ReactNode } from 'react'
import {
  BookOpen,
  Headphones,
  Layers,
  MessageCircle,
  PenLine,
} from 'lucide-react'
import type { TimerSubject } from '@/lib/types'
import { SUBJECT_VISUALS } from '@/lib/subjectVisuals'
import type { TimerRecordSortOrder } from '@/lib/timerRecordView'

// ===== 科目配置：标签、图标、颜色 =====
export const SUBJECT_CONFIG: Record<TimerSubject, { label: string; icon: ReactNode; badgeClass: string; gradientFrom: string; gradientTo: string }> = {
  reading: { label: SUBJECT_VISUALS.reading.label, icon: <BookOpen className="h-4 w-4" aria-hidden="true" />, badgeClass: SUBJECT_VISUALS.reading.badgeClass, gradientFrom: SUBJECT_VISUALS.reading.chartColor, gradientTo: 'color-mix(in oklch, var(--subject-reading) 72%, var(--primary))' },
  listening: { label: SUBJECT_VISUALS.listening.label, icon: <Headphones className="h-4 w-4" aria-hidden="true" />, badgeClass: SUBJECT_VISUALS.listening.badgeClass, gradientFrom: SUBJECT_VISUALS.listening.chartColor, gradientTo: 'color-mix(in oklch, var(--subject-listening) 72%, var(--primary))' },
  writing: { label: SUBJECT_VISUALS.writing.label, icon: <PenLine className="h-4 w-4" aria-hidden="true" />, badgeClass: SUBJECT_VISUALS.writing.badgeClass, gradientFrom: SUBJECT_VISUALS.writing.chartColor, gradientTo: 'color-mix(in oklch, var(--subject-writing) 72%, var(--primary))' },
  speaking: { label: SUBJECT_VISUALS.speaking.label, icon: <MessageCircle className="h-4 w-4" aria-hidden="true" />, badgeClass: SUBJECT_VISUALS.speaking.badgeClass, gradientFrom: SUBJECT_VISUALS.speaking.chartColor, gradientTo: 'color-mix(in oklch, var(--subject-speaking) 72%, var(--primary))' },
  general: { label: SUBJECT_VISUALS.general.label, icon: <Layers className="h-4 w-4" aria-hidden="true" />, badgeClass: SUBJECT_VISUALS.general.badgeClass, gradientFrom: SUBJECT_VISUALS.general.chartColor, gradientTo: 'color-mix(in oklch, var(--subject-general) 72%, var(--primary))' },
}

// ===== 时长预设 =====
export const PRESETS = [25, 45, 60]

export const SORT_LABELS: Record<TimerRecordSortOrder, string> = {
  newest: '日期：从新到旧',
  oldest: '日期：从旧到新',
  'duration-desc': '时长：从长到短',
  'duration-asc': '时长：从短到长',
}

// ===== 格式化计时器显示 MM:SS =====
export function formatTimerDisplay(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
}

// ===== 格式化时长为可读文本，并保留精确秒数 =====
export function formatDuration(seconds: number): string {
  const totalSeconds = Math.max(0, Math.floor(seconds))
  const h = Math.floor(totalSeconds / 3600)
  const m = Math.floor((totalSeconds % 3600) / 60)
  const s = totalSeconds % 60

  if (h > 0) {
    return `${h}小时${m > 0 ? `${m}分钟` : ''}${s > 0 ? `${s}秒` : ''}`
  }
  if (m > 0) {
    return `${m}分钟${s > 0 ? `${s}秒` : ''}`
  }
  return `${s}秒`
}

export function formatDateCN(dateStr: string): string {
  const [, month, day] = dateStr.split('-')
  return `${parseInt(month)}月${parseInt(day)}日`
}
