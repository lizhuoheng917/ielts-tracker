import {
  CORE_SUBJECT_KEYS,
  SCORE_SCALE_META,
  WORKSPACE_PRESETS,
  isDefaultIeltsWorkspace,
  type WorkspaceConfig,
} from './workspaceConfig'

/**
 * Returns a compact single-line context instruction for AI requests when the
 * learner has switched away from the default IELTS workspace (or customized
 * subject names / scales / goal title). Empty string for untouched IELTS mode.
 */
export function buildWorkspaceAiContextPrefix(config: WorkspaceConfig): string {
  if (isDefaultIeltsWorkspace(config)) return ''

  const presetName = WORKSPACE_PRESETS[config.profileId].name
  const subjectMapping = CORE_SUBJECT_KEYS.map((key) => {
    const label = config.subjectLabels[key]
    const scale = SCORE_SCALE_META[config.subjectScoreScales[key]].shortLabel
    return `${key}=${label}(${scale})`
  }).join('、')
  const vocabLabel = config.subjectLabels.vocabulary
  const generalLabel = config.subjectLabels.general

  return `[学习工作台语境：模式=${presetName}；主目标=${config.primaryGoalTitle}；科目槽位映射：${subjectMapping}、vocabulary=${vocabLabel}、general=${generalLabel}。注意：快照中的分数已归一化到0-9存储，请使用上述中文科目名称回复；若生成计划草稿，category仍填写对应英文槽位键名。]`
}

/**
 * Prepends the workspace context prefix to a user AI prompt while strictly
 * respecting the gateway character limit.
 */
export function withWorkspaceAiContext(
  userInput: string,
  config: WorkspaceConfig,
  maxLength = 2_000,
): string {
  const prefix = buildWorkspaceAiContextPrefix(config)
  if (!prefix) return userInput.slice(0, maxLength)
  const separator = '\n\n'
  const available = Math.max(0, maxLength - prefix.length - separator.length)
  if (available === 0) return prefix.slice(0, maxLength)
  return `${prefix}${separator}${userInput.slice(0, available)}`
}
