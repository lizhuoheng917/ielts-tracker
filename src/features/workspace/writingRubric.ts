import type { WritingModule, WritingTask } from '@/ai/writingFeedback'
import type { PracticeType } from '@/lib/types'
import type { WorkspaceConfig } from './workspaceConfig'

export type WritingExamId = 'ielts' | 'kaoyan_en1' | 'kaoyan_en2'
export type KaoyanTaskId = 'partA' | 'partB'

export const WRITING_EXAM_IDS: readonly WritingExamId[] = [
  'ielts',
  'kaoyan_en1',
  'kaoyan_en2',
]

export interface KaoyanTaskMeta {
  id: KaoyanTaskId
  label: string
  shortLabel: string
  maxScore: number
  minWords: number
  promptPlaceholder: string
}

export interface WritingExamPreset {
  id: WritingExamId
  name: string
  shortName: string
  description: string
  tasks?: Record<KaoyanTaskId, KaoyanTaskMeta>
}

export const MAX_PROMPT_TEXT_LENGTH = 4_000

export const WRITING_EXAM_PRESETS: Record<WritingExamId, WritingExamPreset> = {
  ielts: {
    id: 'ielts',
    name: '雅思 IELTS',
    shortName: '雅思',
    description: 'Academic / General Training · Task 1 / Task 2（9 分制）',
  },
  kaoyan_en1: {
    id: 'kaoyan_en1',
    name: '考研英语一',
    shortName: '英语一',
    description: '小作文应用文（10 分）· 大作文图画作文（20 分）',
    tasks: {
      partA: {
        id: 'partA',
        label: '小作文 · 应用文',
        shortLabel: '小作文',
        maxScore: 10,
        minWords: 100,
        promptPlaceholder: '粘贴考研英语一小作文题目要求（书信 / 通知 / 备忘录等，约 100 词）…',
      },
      partB: {
        id: 'partB',
        label: '大作文 · 图画作文',
        shortLabel: '大作文',
        maxScore: 20,
        minWords: 160,
        promptPlaceholder: '粘贴考研英语一大作文文字描述，或切换为「图片」直接上传真题图画…',
      },
    },
  },
  kaoyan_en2: {
    id: 'kaoyan_en2',
    name: '考研英语二',
    shortName: '英语二',
    description: '小作文应用文（10 分）· 大作文图表作文（15 分）',
    tasks: {
      partA: {
        id: 'partA',
        label: '小作文 · 应用文',
        shortLabel: '小作文',
        maxScore: 10,
        minWords: 100,
        promptPlaceholder: '粘贴考研英语二小作文题目要求（书信 / 通知等，约 100 词）…',
      },
      partB: {
        id: 'partB',
        label: '大作文 · 图表作文',
        shortLabel: '大作文',
        maxScore: 15,
        minWords: 150,
        promptPlaceholder: '粘贴考研英语二大作文题目与图表数据，或切换为「图片」直接上传图表…',
      },
    },
  },
}

export function isWritingExamId(value: unknown): value is WritingExamId {
  return typeof value === 'string' && (WRITING_EXAM_IDS as readonly string[]).includes(value)
}

export function isKaoyanExamId(value: WritingExamId): value is 'kaoyan_en1' | 'kaoyan_en2' {
  return value === 'kaoyan_en1' || value === 'kaoyan_en2'
}

const IELTS_ONLY_EXAM_IDS: readonly WritingExamId[] = ['ielts']
const KAOYAN_ONLY_EXAM_IDS: readonly WritingExamId[] = ['kaoyan_en1', 'kaoyan_en2']

export function getAvailableWritingExamIds(config: WorkspaceConfig): readonly WritingExamId[] {
  if (config.profileId === 'ielts') return IELTS_ONLY_EXAM_IDS
  if (config.profileId === 'kaoyan') return KAOYAN_ONLY_EXAM_IDS
  return WRITING_EXAM_IDS
}

export function getDefaultWritingExamId(config: WorkspaceConfig): WritingExamId {
  if (config.profileId !== 'kaoyan') return 'ielts'
  if (config.subjectLabels.reading.includes('英语二')) return 'kaoyan_en2'
  return 'kaoyan_en1'
}

export function getWritingFeedbackTabType(config: WorkspaceConfig): PracticeType {
  return config.profileId === 'kaoyan' ? 'reading' : 'writing'
}

export function mapKaoyanTaskToWire(task: KaoyanTaskId): {
  module: WritingModule
  task: WritingTask
} {
  if (task === 'partA') {
    return { module: 'general_training', task: 'task1' }
  }
  return { module: 'academic', task: 'task2' }
}

export function decorateKaoyanPromptText(
  examId: 'kaoyan_en1' | 'kaoyan_en2',
  task: KaoyanTaskId,
  promptText: string,
): string {
  const preset = WRITING_EXAM_PRESETS[examId]
  const taskMeta = preset.tasks![task]
  const header = `[批改语境：${preset.name} ${taskMeta.label}，满分 ${taskMeta.maxScore} 分，建议不少于 ${taskMeta.minWords} 词。请按考研写作要求（审题切题、结构衔接、词汇语法多样性、格式得体）给出中文诊断与逐句改写建议。]`
  const trimmed = promptText.trim()
  const separator = '\n\n'
  const available = Math.max(0, MAX_PROMPT_TEXT_LENGTH - header.length - separator.length)
  if (available === 0) return header.slice(0, MAX_PROMPT_TEXT_LENGTH)
  return `${header}${separator}${trimmed.slice(0, available)}`
}

export function convertBandToKaoyanScore(
  overallBand: number | null,
  maxScore: number,
): number | null {
  if (overallBand === null || !Number.isFinite(overallBand) || overallBand <= 0 || maxScore <= 0) {
    return null
  }
  const scaled = (overallBand / 9) * maxScore
  const rounded = Math.round(scaled * 2) / 2
  return Math.min(maxScore, Math.max(0, rounded))
}

export function detectWritingReportExamId(promptText: string | undefined | null): WritingExamId {
  const text = typeof promptText === 'string' ? promptText : ''
  if (text.includes('批改语境：考研英语一') || text.includes('考研英语一')) return 'kaoyan_en1'
  if (text.includes('批改语境：考研英语二') || text.includes('考研英语二')) return 'kaoyan_en2'
  return 'ielts'
}

export function matchesWorkspaceWritingMode(
  config: WorkspaceConfig,
  promptText: string | undefined | null,
): boolean {
  const examId = detectWritingReportExamId(promptText)
  if (config.profileId === 'ielts') return examId === 'ielts'
  if (config.profileId === 'kaoyan') return isKaoyanExamId(examId)
  return true
}
