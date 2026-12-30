import { describe, expect, it } from 'vitest'

import {
  createKaoyanWorkspaceConfig,
  createWorkspaceConfigFromPreset,
} from './workspaceConfig'
import {
  MAX_PROMPT_TEXT_LENGTH,
  convertBandToKaoyanScore,
  decorateKaoyanPromptText,
  detectWritingReportExamId,
  getAvailableWritingExamIds,
  getDefaultWritingExamId,
  getWritingFeedbackTabType,
  mapKaoyanTaskToWire,
  matchesWorkspaceWritingMode,
} from './writingRubric'

describe('writingRubric', () => {
  it('infers default writing exam and Practice tab from workspace profile', () => {
    const ielts = createWorkspaceConfigFromPreset('ielts')
    expect(getDefaultWritingExamId(ielts)).toBe('ielts')
    expect(getWritingFeedbackTabType(ielts)).toBe('writing')

    const kaoyan1 = createKaoyanWorkspaceConfig({ english: '考研英语一' })
    expect(getDefaultWritingExamId(kaoyan1)).toBe('kaoyan_en1')
    expect(getWritingFeedbackTabType(kaoyan1)).toBe('reading')

    const kaoyan2 = createKaoyanWorkspaceConfig({ english: '考研英语二' })
    expect(getDefaultWritingExamId(kaoyan2)).toBe('kaoyan_en2')
    expect(getWritingFeedbackTabType(kaoyan2)).toBe('reading')

    expect(getAvailableWritingExamIds(ielts)).toEqual(['ielts'])
    expect(getAvailableWritingExamIds(kaoyan1)).toEqual(['kaoyan_en1', 'kaoyan_en2'])
    expect(getAvailableWritingExamIds(createWorkspaceConfigFromPreset('general'))).toEqual([
      'ielts',
      'kaoyan_en1',
      'kaoyan_en2',
    ])
  })

  it('maps Kaoyan partA and partB cleanly onto WritingSubmissionV4 module/task pairs', () => {
    expect(mapKaoyanTaskToWire('partA')).toEqual({ module: 'general_training', task: 'task1' })
    expect(mapKaoyanTaskToWire('partB')).toEqual({ module: 'academic', task: 'task2' })
  })

  it('decorates Kaoyan prompt text with rubric metadata within the 4000-char limit', () => {
    const decorated = decorateKaoyanPromptText('kaoyan_en1', 'partB', 'Drawings show two students.')
    expect(decorated).toContain('考研英语一')
    expect(decorated).toContain('满分 20 分')
    expect(decorated).toContain('Drawings show two students.')

    const huge = 'a'.repeat(5_000)
    const bounded = decorateKaoyanPromptText('kaoyan_en2', 'partA', huge)
    expect(bounded.length).toBeLessThanOrEqual(MAX_PROMPT_TEXT_LENGTH)
    expect(bounded).toContain('考研英语二')
  })

  it('converts 0..9 overall band into 0.5-step Kaoyan reference scores', () => {
    expect(convertBandToKaoyanScore(null, 20)).toBeNull()
    expect(convertBandToKaoyanScore(0, 10)).toBeNull()
    expect(convertBandToKaoyanScore(9, 20)).toBe(20)
    expect(convertBandToKaoyanScore(6.5, 20)).toBe(14.5)
    expect(convertBandToKaoyanScore(6.5, 15)).toBe(11)
    expect(convertBandToKaoyanScore(6.5, 10)).toBe(7)
  })

  it('detects writing report exam id and isolates history by active workspace mode', () => {
    const ieltsPrompt = 'Some people think technology improves education.'
    const en1Prompt = decorateKaoyanPromptText('kaoyan_en1', 'partB', 'Two students discussing goals.')
    const en2Prompt = decorateKaoyanPromptText('kaoyan_en2', 'partB', 'Bar chart of campus reading.')

    expect(detectWritingReportExamId(ieltsPrompt)).toBe('ielts')
    expect(detectWritingReportExamId(undefined)).toBe('ielts')
    expect(detectWritingReportExamId(en1Prompt)).toBe('kaoyan_en1')
    expect(detectWritingReportExamId(en2Prompt)).toBe('kaoyan_en2')

    const ieltsCfg = createWorkspaceConfigFromPreset('ielts')
    const kaoyanCfg = createKaoyanWorkspaceConfig({ english: '考研英语一' })
    const generalCfg = createWorkspaceConfigFromPreset('general')

    expect(matchesWorkspaceWritingMode(ieltsCfg, ieltsPrompt)).toBe(true)
    expect(matchesWorkspaceWritingMode(ieltsCfg, en1Prompt)).toBe(false)
    expect(matchesWorkspaceWritingMode(ieltsCfg, en2Prompt)).toBe(false)

    expect(matchesWorkspaceWritingMode(kaoyanCfg, ieltsPrompt)).toBe(false)
    expect(matchesWorkspaceWritingMode(kaoyanCfg, en1Prompt)).toBe(true)
    expect(matchesWorkspaceWritingMode(kaoyanCfg, en2Prompt)).toBe(true)

    expect(matchesWorkspaceWritingMode(generalCfg, ieltsPrompt)).toBe(true)
    expect(matchesWorkspaceWritingMode(generalCfg, en1Prompt)).toBe(true)
    expect(matchesWorkspaceWritingMode(generalCfg, en2Prompt)).toBe(true)
  })
})
