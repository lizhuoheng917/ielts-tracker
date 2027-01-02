import { aiArtifactToMarkdown, type WritingFeedbackArtifactV2 } from '@/ai/artifactRepository'
import { type PracticeRecordSortOrder } from '@/lib/practiceRecordView'
import { SUBJECT_VISUALS } from '@/lib/subjectVisuals'
import type { PracticeType } from '@/lib/types'

export const TYPE_COLOR_MAP: Record<PracticeType, string> = {
  reading: SUBJECT_VISUALS.reading.chartColor,
  listening: SUBJECT_VISUALS.listening.chartColor,
  writing: SUBJECT_VISUALS.writing.chartColor,
  speaking: SUBJECT_VISUALS.speaking.chartColor,
}

export const TYPE_LABEL_MAP: Record<PracticeType, string> = {
  reading: '阅读',
  listening: '听力',
  writing: '写作',
  speaking: '口语',
}

export const SORT_LABELS: Record<PracticeRecordSortOrder, string> = {
  newest: '日期：从新到旧',
  oldest: '日期：从旧到新',
  'score-desc': '分数：从高到低',
  'score-asc': '分数：从低到高',
  'duration-desc': '时长：从长到短',
  'duration-asc': '时长：从短到长',
}

export const formatScore = (s: number) => {
  if (Number.isInteger(s)) return s.toString()
  return s.toFixed(1)
}

export const formatDuration = (minutes: number) => {
  if (minutes < 60) return `${minutes}分钟`
  const hours = Math.floor(minutes / 60)
  const remainingMinutes = minutes % 60
  return remainingMinutes > 0
    ? `${hours}小时${remainingMinutes}分`
    : `${hours}小时`
}

export const formatDateCN = (date: string) => {
  const [, month, day] = date.split('-')
  return `${Number(month)}月${Number(day)}日`
}

export function downloadWritingReport(report: WritingFeedbackArtifactV2) {
  const fileName = `lexi-writing-${report.createdAt.slice(0, 10)}.md`
  void import('@/lib/nativeRuntime').then(({ downloadOrShareTextFile }) =>
    downloadOrShareTextFile({
      fileName,
      content: aiArtifactToMarkdown(report),
      mimeType: 'text/markdown;charset=utf-8',
      title: fileName,
    }),
  )
}
