import { isLocalDate } from '@/lib/localDate'
import type { PlanCategory, PracticeType } from '@/lib/types'

export type WorkspaceProfileId = 'ielts' | 'kaoyan' | 'general'
export type ScoreScaleId = 'band9' | 'scale100' | 'scale150' | 'none'
export type OptionalModuleId = 'words' | 'exam' | 'writingFeedback' | 'diary' | 'achievements'

export const WORKSPACE_PROFILE_IDS: readonly WorkspaceProfileId[] = ['ielts', 'kaoyan', 'general']
export const SCORE_SCALE_IDS: readonly ScoreScaleId[] = ['band9', 'scale100', 'scale150', 'none']
export const CORE_SUBJECT_KEYS: readonly PracticeType[] = ['reading', 'listening', 'writing', 'speaking']
export const ALL_SUBJECT_KEYS: readonly PlanCategory[] = [
  'reading',
  'listening',
  'writing',
  'speaking',
  'vocabulary',
  'general',
]
export const OPTIONAL_MODULE_IDS: readonly OptionalModuleId[] = [
  'words',
  'exam',
  'writingFeedback',
  'diary',
  'achievements',
]

export const MAX_COUNTDOWN_MILESTONES = 4

export interface CountdownMilestone {
  id: string
  title: string
  date: string // YYYY-MM-DD
}

export interface WorkspaceConfig {
  profileId: WorkspaceProfileId
  subtitle: string
  primaryGoalTitle: string
  milestones: CountdownMilestone[]
  subjectLabels: Record<PlanCategory, string>
  subjectScoreScales: Record<PracticeType, ScoreScaleId>
  enabledModules: Record<OptionalModuleId, boolean>
}

export interface WorkspacePresetMeta {
  id: WorkspaceProfileId
  name: string
  shortName: string
  description: string
  config: WorkspaceConfig
}

export interface ScoreScaleMeta {
  id: ScoreScaleId
  label: string
  shortLabel: string
  max: number
  step: number
  unit: string
}

export const SCORE_SCALE_META: Record<ScoreScaleId, ScoreScaleMeta> = {
  band9: {
    id: 'band9',
    label: '9 分制（雅思）',
    shortLabel: '雅思分数',
    max: 9,
    step: 0.5,
    unit: '分',
  },
  scale100: {
    id: 'scale100',
    label: '100 分制（百分制）',
    shortLabel: '百分制',
    max: 100,
    step: 0.5,
    unit: '分',
  },
  scale150: {
    id: 'scale150',
    label: '150 分制（考研数学/专业课）',
    shortLabel: '150分制',
    max: 150,
    step: 0.5,
    unit: '分',
  },
  none: {
    id: 'none',
    label: '不计分',
    shortLabel: '不计分',
    max: 0,
    step: 0,
    unit: '',
  },
}

export const WORKSPACE_PRESETS: Record<WorkspaceProfileId, WorkspacePresetMeta> = {
  ielts: {
    id: 'ielts',
    name: '雅思备考',
    shortName: '雅思',
    description: '听说读写四科 + 9 分制模考 + Lexi Words 与 AI 写作批改。',
    config: {
      profileId: 'ielts',
      subtitle: '雅思学习规划与复盘',
      primaryGoalTitle: '雅思考试',
      milestones: [],
      subjectLabels: {
        reading: '阅读',
        listening: '听力',
        writing: '写作',
        speaking: '口语',
        vocabulary: '词汇',
        general: '综合',
      },
      subjectScoreScales: {
        reading: 'band9',
        listening: 'band9',
        writing: 'band9',
        speaking: 'band9',
      },
      enabledModules: {
        words: true,
        exam: true,
        writingFeedback: true,
        diary: true,
        achievements: true,
      },
    },
  },
  kaoyan: {
    id: 'kaoyan',
    name: '考研备考',
    shortName: '考研',
    description: '英语/政治（100 分制）、数学/专业课（150 分制），可按需开关模块。',
    config: {
      profileId: 'kaoyan',
      subtitle: '考研备考规划与复盘',
      primaryGoalTitle: '考研初试',
      milestones: [],
      subjectLabels: {
        reading: '考研英语',
        listening: '考研政治',
        writing: '考研数学',
        speaking: '专业课',
        vocabulary: '英语词汇',
        general: '综合',
      },
      subjectScoreScales: {
        reading: 'scale100',
        listening: 'scale100',
        writing: 'scale150',
        speaking: 'scale150',
      },
      enabledModules: {
        words: true,
        exam: true,
        writingFeedback: true,
        diary: true,
        achievements: true,
      },
    },
  },
  general: {
    id: 'general',
    name: '通用工作台',
    shortName: '通用',
    description: '自定义学科与课程，默认关闭语言类专属入口，保持界面清爽。',
    config: {
      profileId: 'general',
      subtitle: '个人学习规划与复盘',
      primaryGoalTitle: '目标节点',
      milestones: [],
      subjectLabels: {
        reading: '核心课 A',
        listening: '核心课 B',
        writing: '实践写作',
        speaking: '拓展项目',
        vocabulary: '词卡记忆',
        general: '综合',
      },
      subjectScoreScales: {
        reading: 'scale100',
        listening: 'scale100',
        writing: 'scale100',
        speaking: 'scale100',
      },
      enabledModules: {
        words: false,
        exam: true,
        writingFeedback: false,
        diary: true,
        achievements: true,
      },
    },
  },
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isWorkspaceProfileId(value: unknown): value is WorkspaceProfileId {
  return typeof value === 'string' && (WORKSPACE_PROFILE_IDS as readonly string[]).includes(value)
}

function isScoreScaleId(value: unknown): value is ScoreScaleId {
  return typeof value === 'string' && (SCORE_SCALE_IDS as readonly string[]).includes(value)
}

export const KAOYAN_ENGLISH_OPTIONS = ['考研英语一', '考研英语二'] as const
export const KAOYAN_MATH_OPTIONS = [
  '考研数学一',
  '考研数学二',
  '考研数学三',
  '专业课一（不考数学）',
] as const

export interface KaoyanTrackOptions {
  english?: string
  math?: string
  major?: string
}

export function createKaoyanWorkspaceConfig(
  options: KaoyanTrackOptions = {},
): WorkspaceConfig {
  const base = createWorkspaceConfigFromPreset('kaoyan')
  const english = options.english?.trim().slice(0, 16) || base.subjectLabels.reading
  const math = options.math?.trim().slice(0, 16) || base.subjectLabels.writing
  const major = options.major?.trim().slice(0, 16) || base.subjectLabels.speaking

  return {
    ...base,
    subjectLabels: {
      ...base.subjectLabels,
      reading: english,
      listening: '考研政治',
      writing: math,
      speaking: major,
    },
  }
}

export function createWorkspaceConfigFromPreset(profileId: WorkspaceProfileId): WorkspaceConfig {
  const preset = WORKSPACE_PRESETS[profileId].config
  return {
    profileId: preset.profileId,
    subtitle: preset.subtitle,
    primaryGoalTitle: preset.primaryGoalTitle,
    milestones: [],
    subjectLabels: { ...preset.subjectLabels },
    subjectScoreScales: { ...preset.subjectScoreScales },
    enabledModules: { ...preset.enabledModules },
  }
}

export function normalizeCountdownMilestones(input: unknown): CountdownMilestone[] {
  if (!Array.isArray(input)) return []
  const result: CountdownMilestone[] = []
  const seenIds = new Set<string>()
  for (const item of input) {
    if (result.length >= MAX_COUNTDOWN_MILESTONES) break
    if (!isRecord(item)) continue
    const rawId = typeof item.id === 'string' ? item.id.trim() : ''
    const rawTitle = typeof item.title === 'string' ? item.title.trim().slice(0, 24) : ''
    const rawDate = typeof item.date === 'string' ? item.date.trim() : ''
    if (!rawId || seenIds.has(rawId) || !rawTitle || !isLocalDate(rawDate)) continue
    seenIds.add(rawId)
    result.push({ id: rawId, title: rawTitle, date: rawDate })
  }
  return result
}

export function normalizeWorkspaceConfig(input: unknown): WorkspaceConfig {
  if (!isRecord(input)) {
    return createWorkspaceConfigFromPreset('ielts')
  }

  const profileId: WorkspaceProfileId = isWorkspaceProfileId(input.profileId)
    ? input.profileId
    : 'ielts'
  const fallback = createWorkspaceConfigFromPreset(profileId)

  const subtitle = typeof input.subtitle === 'string' && input.subtitle.trim().length > 0
    ? input.subtitle.trim().slice(0, 40)
    : fallback.subtitle

  const primaryGoalTitle = typeof input.primaryGoalTitle === 'string' && input.primaryGoalTitle.trim().length > 0
    ? input.primaryGoalTitle.trim().slice(0, 24)
    : fallback.primaryGoalTitle

  const milestones = normalizeCountdownMilestones(input.milestones)

  const rawLabels = isRecord(input.subjectLabels) ? input.subjectLabels : {}
  const subjectLabels = { ...fallback.subjectLabels }
  for (const key of ALL_SUBJECT_KEYS) {
    const candidate = rawLabels[key]
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      subjectLabels[key] = candidate.trim().slice(0, 16)
    }
  }

  const rawScales = isRecord(input.subjectScoreScales) ? input.subjectScoreScales : {}
  const subjectScoreScales = { ...fallback.subjectScoreScales }
  for (const key of CORE_SUBJECT_KEYS) {
    const candidate = rawScales[key]
    if (isScoreScaleId(candidate)) {
      subjectScoreScales[key] = candidate
    }
  }

  const rawModules = isRecord(input.enabledModules) ? input.enabledModules : {}
  const enabledModules = { ...fallback.enabledModules }
  for (const key of OPTIONAL_MODULE_IDS) {
    const candidate = rawModules[key]
    if (typeof candidate === 'boolean') {
      enabledModules[key] = candidate
    }
  }

  return {
    profileId,
    subtitle,
    primaryGoalTitle,
    milestones,
    subjectLabels,
    subjectScoreScales,
    enabledModules,
  }
}

export function isDefaultIeltsWorkspace(config: WorkspaceConfig): boolean {
  if (config.profileId !== 'ielts') return false
  const defaults = WORKSPACE_PRESETS.ielts.config
  if (config.primaryGoalTitle !== defaults.primaryGoalTitle) return false
  for (const key of ALL_SUBJECT_KEYS) {
    if (config.subjectLabels[key] !== defaults.subjectLabels[key]) return false
  }
  for (const key of CORE_SUBJECT_KEYS) {
    if (config.subjectScoreScales[key] !== defaults.subjectScoreScales[key]) return false
  }
  return true
}

export function getScoreScaleMeta(scale: ScoreScaleId): ScoreScaleMeta {
  return SCORE_SCALE_META[scale]
}

/**
 * Encodes a user-entered score into the existing 0..9 sync wire range so
 * Supabase RPCs and local backup validation stay 100% compatible without
 * schema changes.
 */
export function encodeScoreForStorage(
  rawScore: number,
  scale: ScoreScaleId,
): number | undefined {
  if (scale === 'none' || !Number.isFinite(rawScore) || rawScore <= 0) {
    return undefined
  }
  if (scale === 'band9') {
    return Math.min(9, Math.max(1, Math.round(rawScore * 2) / 2))
  }
  const { max } = SCORE_SCALE_META[scale]
  const clamped = Math.min(max, Math.max(0.5, rawScore))
  return Number(((clamped / max) * 9).toFixed(4))
}

/**
 * Decodes a 0..9 stored score back into the subject's configured display scale,
 * rounding to 0.5 increments for lossless round-trips on 0.5..100 and 0.5..150.
 */
export function decodeScoreFromStorage(
  wireScore: number | undefined,
  scale: ScoreScaleId,
): number | undefined {
  if (scale === 'none' || typeof wireScore !== 'number' || !Number.isFinite(wireScore) || wireScore <= 0) {
    return undefined
  }
  if (scale === 'band9') {
    return Math.min(9, Math.max(1, Math.round(wireScore * 2) / 2))
  }
  const { max } = SCORE_SCALE_META[scale]
  const decoded = (wireScore / 9) * max
  return Math.min(max, Math.max(0, Math.round(decoded * 2) / 2))
}

export function formatWorkspaceScore(
  wireScore: number | undefined,
  scale: ScoreScaleId,
): string {
  const decoded = decodeScoreFromStorage(wireScore, scale)
  if (decoded === undefined) return '—'
  return Number.isInteger(decoded) ? String(decoded) : decoded.toFixed(1)
}

export function getWorkspaceSubjectLabel(
  config: WorkspaceConfig,
  key: string,
): string {
  if ((ALL_SUBJECT_KEYS as readonly string[]).includes(key)) {
    return config.subjectLabels[key as PlanCategory]
  }
  return config.subjectLabels.general
}

export function isRouteEnabledInWorkspace(
  routeId: string,
  config: WorkspaceConfig,
): boolean {
  switch (routeId) {
    case 'words':
      return config.enabledModules.words
    case 'exam':
      return config.enabledModules.exam
    case 'diary':
      return config.enabledModules.diary
    case 'achievements':
      return config.enabledModules.achievements
    default:
      return true
  }
}
