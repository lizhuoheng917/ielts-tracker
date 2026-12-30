import { describe, expect, it } from 'vitest'

import {
  KAOYAN_ENGLISH_OPTIONS,
  KAOYAN_MATH_OPTIONS,
  MAX_COUNTDOWN_MILESTONES,
  createKaoyanWorkspaceConfig,
  createWorkspaceConfigFromPreset,
  decodeScoreFromStorage,
  encodeScoreForStorage,
  formatWorkspaceScore,
  isDefaultIeltsWorkspace,
  isRouteEnabledInWorkspace,
  normalizeCountdownMilestones,
  normalizeWorkspaceConfig,
  WORKSPACE_PRESETS,
} from './workspaceConfig'
import {
  buildWorkspaceAiContextPrefix,
  withWorkspaceAiContext,
} from './workspaceAiContext'

describe('workspaceConfig', () => {
  it('provides independent preset clones for ielts, kaoyan, and general', () => {
    const ielts = createWorkspaceConfigFromPreset('ielts')
    ielts.subjectLabels.reading = '自定义'
    expect(WORKSPACE_PRESETS.ielts.config.subjectLabels.reading).toBe('阅读')

    const kaoyan = createWorkspaceConfigFromPreset('kaoyan')
    expect(kaoyan.subjectLabels.reading).toBe('考研英语')
    expect(kaoyan.subjectLabels.listening).toBe('考研政治')
    expect(kaoyan.subjectLabels.writing).toBe('考研数学')
    expect(kaoyan.subjectLabels.speaking).toBe('专业课')
    expect(kaoyan.subjectScoreScales.reading).toBe('scale100')
    expect(kaoyan.subjectScoreScales.writing).toBe('scale150')
    expect(kaoyan.enabledModules.writingFeedback).toBe(true)

    const general = createWorkspaceConfigFromPreset('general')
    expect(general.enabledModules.words).toBe(false)
    expect(general.enabledModules.writingFeedback).toBe(false)
    expect(general.subjectScoreScales.reading).toBe('scale100')
  })

  it('normalizes legacy or partial configs safely to ielts defaults', () => {
    expect(normalizeWorkspaceConfig(undefined)).toEqual(createWorkspaceConfigFromPreset('ielts'))
    expect(normalizeWorkspaceConfig(null)).toEqual(createWorkspaceConfigFromPreset('ielts'))

    const partial = normalizeWorkspaceConfig({
      profileId: 'kaoyan',
      subtitle: '  ',
      subjectLabels: { reading: '  英语一  ', writing: '' },
      subjectScoreScales: { reading: 'scale100', writing: 'invalid' },
      enabledModules: { words: false, exam: 'yes' },
    })

    expect(partial.profileId).toBe('kaoyan')
    expect(partial.subtitle).toBe('考研备考规划与复盘')
    expect(partial.subjectLabels.reading).toBe('英语一')
    expect(partial.subjectLabels.writing).toBe('考研数学')
    expect(partial.subjectScoreScales.reading).toBe('scale100')
    expect(partial.subjectScoreScales.writing).toBe('scale150')
    expect(partial.enabledModules.words).toBe(false)
    expect(partial.enabledModules.exam).toBe(true)
  })

  it('round-trips band9, scale100, and scale150 scores losslessly in 0.5 steps within 0..9', () => {
    expect(encodeScoreForStorage(0, 'band9')).toBeUndefined()
    expect(encodeScoreForStorage(75, 'none')).toBeUndefined()
    expect(decodeScoreFromStorage(5, 'none')).toBeUndefined()

    for (let raw = 1; raw <= 9; raw += 0.5) {
      const encoded = encodeScoreForStorage(raw, 'band9')!
      expect(encoded).toBeGreaterThanOrEqual(1)
      expect(encoded).toBeLessThanOrEqual(9)
      expect(decodeScoreFromStorage(encoded, 'band9')).toBe(raw)
    }

    for (let raw = 0.5; raw <= 100; raw += 0.5) {
      const encoded = encodeScoreForStorage(raw, 'scale100')!
      expect(encoded).toBeGreaterThan(0)
      expect(encoded).toBeLessThanOrEqual(9)
      expect(decodeScoreFromStorage(encoded, 'scale100')).toBe(raw)
    }

    for (let raw = 0.5; raw <= 150; raw += 0.5) {
      const encoded = encodeScoreForStorage(raw, 'scale150')!
      expect(encoded).toBeGreaterThan(0)
      expect(encoded).toBeLessThanOrEqual(9)
      expect(decodeScoreFromStorage(encoded, 'scale150')).toBe(raw)
    }

    expect(formatWorkspaceScore(encodeScoreForStorage(127.5, 'scale150'), 'scale150')).toBe('127.5')
    expect(formatWorkspaceScore(encodeScoreForStorage(82, 'scale100'), 'scale100')).toBe('82')
    expect(formatWorkspaceScore(undefined, 'band9')).toBe('—')
  })

  it('filters optional routes while keeping core routes always accessible', () => {
    const general = createWorkspaceConfigFromPreset('general')
    expect(isRouteEnabledInWorkspace('today', general)).toBe(true)
    expect(isRouteEnabledInWorkspace('plans', general)).toBe(true)
    expect(isRouteEnabledInWorkspace('practice', general)).toBe(true)
    expect(isRouteEnabledInWorkspace('review', general)).toBe(true)
    expect(isRouteEnabledInWorkspace('settings', general)).toBe(true)
    expect(isRouteEnabledInWorkspace('words', general)).toBe(false)

    general.enabledModules.exam = false
    general.enabledModules.diary = false
    general.enabledModules.achievements = false
    expect(isRouteEnabledInWorkspace('exam', general)).toBe(false)
    expect(isRouteEnabledInWorkspace('diary', general)).toBe(false)
    expect(isRouteEnabledInWorkspace('achievements', general)).toBe(false)
  })

  it('normalizes primaryGoalTitle and bounded milestones', () => {
    const milestones = normalizeCountdownMilestones([
      { id: '1', title: ' 六级 ', date: '2026-12-19' },
      { id: '1', title: '重复 ID', date: '2026-12-20' },
      { id: '2', title: '', date: '2026-12-21' },
      { id: '3', title: '非法日期', date: '2026-13-40' },
      { id: '4', title: '期末考试', date: '2027-01-10' },
      { id: '5', title: '复试准备', date: '2027-03-01' },
      { id: '6', title: '毕业答辩', date: '2027-05-15' },
      { id: '7', title: '超出上限', date: '2027-06-01' },
    ])

    expect(milestones).toHaveLength(MAX_COUNTDOWN_MILESTONES)
    expect(milestones.map((item) => item.id)).toEqual(['1', '4', '5', '6'])
    expect(milestones[0]?.title).toBe('六级')

    const normalized = normalizeWorkspaceConfig({
      profileId: 'kaoyan',
      primaryGoalTitle: '  ',
      milestones,
    })
    expect(normalized.primaryGoalTitle).toBe('考研初试')
    expect(normalized.milestones).toHaveLength(4)
  })

  it('emits AI context prefix only for non-default workspaces and caps length', () => {
    const defaultIelts = createWorkspaceConfigFromPreset('ielts')
    expect(isDefaultIeltsWorkspace(defaultIelts)).toBe(true)
    expect(buildWorkspaceAiContextPrefix(defaultIelts)).toBe('')
    expect(withWorkspaceAiContext('生成建议', defaultIelts)).toBe('生成建议')

    const kaoyan = createWorkspaceConfigFromPreset('kaoyan')
    expect(isDefaultIeltsWorkspace(kaoyan)).toBe(false)
    const prefix = buildWorkspaceAiContextPrefix(kaoyan)
    expect(prefix).toContain('考研备考')
    expect(prefix).toContain('reading=考研英语(百分制)')
    expect(prefix).toContain('writing=考研数学(150分制)')
    expect(prefix).toContain('主目标=考研初试')

    const longInput = 'a'.repeat(2_500)
    const combined = withWorkspaceAiContext(longInput, kaoyan, 2_000)
    expect(combined.length).toBeLessThanOrEqual(2_000)
    expect(combined.startsWith(prefix)).toBe(true)
  })

  it('builds customized Kaoyan track configs with 100/100/150/150 scales', () => {
    expect(KAOYAN_ENGLISH_OPTIONS).toContain('考研英语二')
    expect(KAOYAN_MATH_OPTIONS).toContain('考研数学二')

    const custom = createKaoyanWorkspaceConfig({
      english: '考研英语二',
      math: '考研数学二',
      major: '408 计算机',
    })

    expect(custom.profileId).toBe('kaoyan')
    expect(custom.subjectLabels.reading).toBe('考研英语二')
    expect(custom.subjectLabels.listening).toBe('考研政治')
    expect(custom.subjectLabels.writing).toBe('考研数学二')
    expect(custom.subjectLabels.speaking).toBe('408 计算机')
    expect(custom.subjectScoreScales).toEqual({
      reading: 'scale100',
      listening: 'scale100',
      writing: 'scale150',
      speaking: 'scale150',
    })
  })
})
