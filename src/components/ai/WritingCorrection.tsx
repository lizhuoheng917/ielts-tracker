import { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileText,
  Image as ImageIcon,
  RefreshCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Square,
  X,
} from 'lucide-react'

import { AiGatewayError } from '@/ai/gateway'
import {
  learnerAiTaskCoordinator,
  learnerAiTaskKey,
  learnerAiTaskScopeKey,
  useLearnerAiTaskState,
} from '@/ai/learnerAiTaskCoordinator'
import { useAiArtifactAccess } from '@/ai/useAiArtifactAccess'
import { aiArtifactToMarkdown, createWritingFeedbackArtifactV2 } from '@/ai/artifactRepository'
import {
  buildWritingContextSnapshot,
  calculateWritingOverallBand,
  countWritingWords,
  createWritingSubmissionV3,
  createWritingSubmissionV4,
  isDeepWritingSubmission,
  materializeStoredWritingSubmission,
  parseWritingFeedbackV2,
  type WritingBand,
  type WritingFeedbackV2,
  type WritingModule,
  type WritingSubmission,
  type WritingTask,
} from '@/ai/writingFeedback'
import {
  prepareWritingPromptImage,
  type PreparedWritingPromptImage,
} from '@/ai/writingPromptImage'
import {
  managedAiQuotaActionState,
  type ManagedAiQuotaState,
} from '@/ai/managedAiQuota'
import { useAccountDialog } from '@/components/account/accountDialogContext'
import { AILoadingState } from '@/components/ai/AILoadingState'
import { AiQuotaNotice } from '@/components/ai/AiQuotaNotice'
import { WritingFeedbackContent } from '@/components/ai/StructuredAIContent'
import { WritingRevisionCoach } from '@/components/ai/WritingRevisionCoach'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { useAiArtifactStore } from '@/stores/aiArtifactStore'
import { useWorkspaceConfig } from '@/features/workspace/useWorkspaceConfig'
import {
  WRITING_EXAM_PRESETS,
  convertBandToKaoyanScore,
  decorateKaoyanPromptText,
  getAvailableWritingExamIds,
  getDefaultWritingExamId,
  isKaoyanExamId,
  isWritingExamId,
  mapKaoyanTaskToWire,
  type KaoyanTaskId,
  type WritingExamId,
} from '@/features/workspace/writingRubric'

const WRITING_DRAFT_VERSION = 4 as const
// Keep the existing storage key so a V2 editor draft can be migrated in place.
const WRITING_DRAFT_PREFIX = 'ielts-tracker:writingDraftV2'

interface WritingDraftV4 {
  version: typeof WRITING_DRAFT_VERSION
  examId?: WritingExamId
  kaoyanTask?: KaoyanTaskId
  module: WritingModule
  task: WritingTask
  bookNumber: string
  testNumber: string
  deepAnalysis: boolean
  promptInputMode: 'text' | 'image'
  promptText: string
  essayText: string
  updatedAt: string
}

interface LegacyWritingDraftV3 {
  version: 3
  module: WritingModule
  task: WritingTask
  bookNumber: string
  testNumber: string
  essayText: string
  updatedAt: string
}

interface LegacyWritingDraftV2 {
  version: 2
  module: WritingModule
  task: WritingTask
  promptText: string
  sourceMaterialDescription: string
  essayText: string
  updatedAt: string
}

interface FeedbackPreview {
  submission: WritingSubmission
  feedback: WritingFeedbackV2
  overallBand: WritingBand | null
  examId: WritingExamId
  kaoyanTask: KaoyanTaskId
  snapshot: ReturnType<typeof buildWritingContextSnapshot>
  source: 'managed'
  runId?: string
  providerArtifactId?: string
  generatedAt: string
  dataAsOf: string
  contextHash: string
  warnings: string[]
}

interface WritingTaskContext {
  submission: WritingSubmission
  snapshot: ReturnType<typeof buildWritingContextSnapshot>
  examId: WritingExamId
  kaoyanTask: KaoyanTaskId
}

type WorkspaceStatus = 'editing' | 'generating' | 'preview' | 'saving' | 'saved' | 'error'

export interface WritingWorkspaceState {
  generating: boolean
  hasUnsavedResult: boolean
}

interface WritingCorrectionProps {
  onWorkspaceStateChange?: (state: WritingWorkspaceState) => void
  quotaActive?: boolean
}

function isWritingModule(value: unknown): value is WritingModule {
  return value === 'academic' || value === 'general_training'
}

function isWritingTask(value: unknown): value is WritingTask {
  return value === 'task1' || value === 'task2'
}

function loadDraft(storageKey: string): WritingDraftV4 | null {
  try {
    const raw = localStorage.getItem(storageKey)
    if (!raw) return null
    const value: unknown = JSON.parse(raw)
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
    const draft = value as Record<string, unknown>
    if (!isWritingModule(draft.module) || !isWritingTask(draft.task) || typeof draft.essayText !== 'string' || typeof draft.updatedAt !== 'string') {
      return null
    }
    if (
      draft.version === WRITING_DRAFT_VERSION
      && typeof draft.bookNumber === 'string'
      && typeof draft.testNumber === 'string'
      && typeof draft.deepAnalysis === 'boolean'
      && (draft.promptInputMode === 'text' || draft.promptInputMode === 'image')
      && typeof draft.promptText === 'string'
    ) {
      return draft as unknown as WritingDraftV4
    }
    if (
      draft.version === 3
      && typeof draft.bookNumber === 'string'
      && typeof draft.testNumber === 'string'
    ) {
      const legacy = draft as unknown as LegacyWritingDraftV3
      return {
        version: WRITING_DRAFT_VERSION,
        module: legacy.module,
        task: legacy.task,
        bookNumber: legacy.bookNumber,
        testNumber: legacy.testNumber,
        deepAnalysis: false,
        promptInputMode: 'text',
        promptText: '',
        essayText: legacy.essayText,
        updatedAt: legacy.updatedAt,
      }
    }
    // Manual V2 prompt/material fields are intentionally retired. Preserve the
    // learner's essay plus the selected module/task when migrating the draft.
    if (
      draft.version === 2
      && typeof draft.promptText === 'string'
      && typeof draft.sourceMaterialDescription === 'string'
    ) {
      const legacy = draft as unknown as LegacyWritingDraftV2
      return {
        version: WRITING_DRAFT_VERSION,
        module: legacy.module,
        task: legacy.task,
        bookNumber: '',
        testNumber: '',
        deepAnalysis: false,
        promptInputMode: 'text',
        promptText: '',
        essayText: legacy.essayText,
        updatedAt: legacy.updatedAt,
      }
    }
    return null
  } catch {
    return null
  }
}

function downloadMarkdown(filename: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/markdown;charset=utf-8' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

function safeFilePart(value: string): string {
  return value.replace(/[^a-z0-9_-]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'report'
}

export function WritingCorrection({ onWorkspaceStateChange, quotaActive = true }: WritingCorrectionProps = {}) {
  const workspaceConfig = useWorkspaceConfig()
  const availableExamIds = getAvailableWritingExamIds(workspaceConfig)
  const defaultExamId = getDefaultWritingExamId(workspaceConfig)
  const access = useAiArtifactAccess()
  const scopeKey = learnerAiTaskScopeKey(access)
  const taskKey = scopeKey
    ? learnerAiTaskKey('writing_feedback', scopeKey, 'practice-writing')
    : null
  const { tasks } = useLearnerAiTaskState()
  const writingTask = taskKey ? tasks[taskKey] : undefined
  const saveWritingFeedback = useAiArtifactStore((state) => state.saveWritingFeedback)
  const { openAccountDialog } = useAccountDialog()

  const [examId, setExamId] = useState<WritingExamId>(defaultExamId)
  const [kaoyanTask, setKaoyanTask] = useState<KaoyanTaskId>('partB')
  const [module, setModule] = useState<WritingModule>('academic')
  const [task, setTask] = useState<WritingTask>('task2')
  const [bookNumber, setBookNumber] = useState('')
  const [testNumber, setTestNumber] = useState('')
  const [deepAnalysis, setDeepAnalysis] = useState(false)
  const [promptInputMode, setPromptInputMode] = useState<'text' | 'image'>('text')
  const [promptText, setPromptText] = useState('')
  const [promptImage, setPromptImage] = useState<PreparedWritingPromptImage | null>(null)
  const [preparingImage, setPreparingImage] = useState(false)
  const [quotaState, setQuotaState] = useState<ManagedAiQuotaState>({ status: 'idle', quota: null })
  const [essayText, setEssayText] = useState('')
  const [status, setStatus] = useState<WorkspaceStatus>('editing')
  const [preview, setPreview] = useState<FeedbackPreview | null>(null)
  const [error, setError] = useState<{ message: string; code?: string } | null>(null)
  const [savedRecordId, setSavedRecordId] = useState<string | null>(null)
  const [loadedDraftStorageKey, setLoadedDraftStorageKey] = useState<string | null>(null)

  const draftStorageKey = useMemo(() => {
    if (access.status !== 'ready') return null
    return access.mode === 'account'
      ? `${WRITING_DRAFT_PREFIX}:account:${access.accountUserId}`
      : `${WRITING_DRAFT_PREFIX}:local`
  }, [access])

  const isKaoyan = isKaoyanExamId(examId)
  const activeKaoyanPreset = isKaoyan ? WRITING_EXAM_PRESETS[examId] : null
  const activeKaoyanTaskMeta = activeKaoyanPreset?.tasks?.[kaoyanTask] ?? null
  const effectiveDeepAnalysis = isKaoyan || deepAnalysis
  const wordCount = useMemo(() => countWritingWords(essayText), [essayText])
  const minimumWords = activeKaoyanTaskMeta
    ? activeKaoyanTaskMeta.minWords
    : (task === 'task1' ? 150 : 250)
  const belowMinimum = wordCount > 0 && wordCount < minimumWords
  const needsTaskOneMaterial = !isKaoyan && module === 'academic' && task === 'task1'
  const inputLocked = status === 'generating' || status === 'saving'
  const quotaAction = managedAiQuotaActionState(quotaState, effectiveDeepAnalysis ? 2 : 1)
  const promptReady = effectiveDeepAnalysis
    ? promptInputMode === 'text' ? Boolean(promptText.trim()) : promptImage !== null
    : Boolean(bookNumber.trim() && testNumber.trim())

  useEffect(() => {
    setLoadedDraftStorageKey(null)
    setExamId(defaultExamId)
    setKaoyanTask('partB')
    setModule('academic')
    setTask('task2')
    setBookNumber('')
    setTestNumber('')
    setDeepAnalysis(false)
    setPromptInputMode('text')
    setPromptText('')
    setPromptImage(null)
    setPreparingImage(false)
    setEssayText('')
    setPreview(null)
    setSavedRecordId(null)
    setError(null)
    setStatus('editing')
    if (!draftStorageKey) return
    const draft = loadDraft(draftStorageKey)
    if (draft) {
      if (isWritingExamId(draft.examId) && availableExamIds.includes(draft.examId)) {
        setExamId(draft.examId)
      }
      if (draft.kaoyanTask === 'partA' || draft.kaoyanTask === 'partB') setKaoyanTask(draft.kaoyanTask)
      setModule(draft.module)
      setTask(draft.task)
      setBookNumber(draft.bookNumber)
      setTestNumber(draft.testNumber)
      setDeepAnalysis(draft.deepAnalysis)
      setPromptInputMode(draft.promptInputMode)
      setPromptText(draft.promptText)
      setEssayText(draft.essayText)
    }
    setLoadedDraftStorageKey(draftStorageKey)
  }, [availableExamIds, defaultExamId, draftStorageKey])

  useEffect(() => {
    if (!draftStorageKey || loadedDraftStorageKey !== draftStorageKey || savedRecordId) return
    const draft: WritingDraftV4 = {
      version: WRITING_DRAFT_VERSION,
      examId,
      kaoyanTask,
      module,
      task,
      bookNumber,
      testNumber,
      deepAnalysis,
      promptInputMode,
      promptText,
      essayText,
      updatedAt: new Date().toISOString(),
    }
    try {
      localStorage.setItem(draftStorageKey, JSON.stringify(draft))
    } catch {
      // The editor remains usable. A save error is shown only when the user
      // explicitly saves a generated report.
    }
  }, [bookNumber, deepAnalysis, draftStorageKey, essayText, examId, kaoyanTask, loadedDraftStorageKey, module, promptInputMode, promptText, savedRecordId, task, testNumber])

  useEffect(() => {
    onWorkspaceStateChange?.({
      generating: status === 'generating',
      hasUnsavedResult: preview !== null && status !== 'saved',
    })
  }, [onWorkspaceStateChange, preview, status])

  useEffect(() => {
    if (!writingTask) return
    if (writingTask.status === 'running' || writingTask.status === 'stopping') {
      setStatus('generating')
      setError(null)
      return
    }
    if (writingTask.status === 'succeeded') {
      const taskContext = writingTask.context as WritingTaskContext | undefined
      const result = writingTask.result
      if (!taskContext || !result) {
        setError({ message: '未生成写作反馈，作文草稿已保留，你可以重新生成。', code: 'INVALID_RESPONSE' })
        setStatus('error')
        return
      }
      try {
        const feedback = parseWritingFeedbackV2(result.content, taskContext.submission)
        const storedSubmission = materializeStoredWritingSubmission(taskContext.submission, feedback)
        const sanitizedSnapshot = {
          ...taskContext.snapshot,
          data: { submission: storedSubmission },
        }
        const generatedAt = result.artifact?.createdAt ?? writingTask.completedAt ?? new Date().toISOString()
        setPreview({
          submission: storedSubmission,
          feedback,
          overallBand: calculateWritingOverallBand(feedback),
          examId: taskContext.examId ?? examId,
          kaoyanTask: taskContext.kaoyanTask ?? kaoyanTask,
          snapshot: sanitizedSnapshot,
          source: result.source,
          runId: result.run?.runId,
          providerArtifactId: result.artifact?.artifactId,
          generatedAt,
          dataAsOf: result.artifact?.dataAsOf ?? taskContext.snapshot.dataAsOf,
          contextHash: result.artifact?.contextHash ?? taskContext.snapshot.contextHash,
          warnings: [...new Set([
            ...taskContext.snapshot.quality.warnings,
            ...result.warnings,
          ])],
        })
        setError(null)
        setStatus('preview')
        setPromptImage(null)
        if (taskKey && isDeepWritingSubmission(taskContext.submission)) {
          learnerAiTaskCoordinator.clearTerminalTask(taskKey)
        }
      } catch {
        setError({ message: '未生成写作反馈，作文草稿已保留，你可以重新生成。', code: 'INVALID_RESPONSE' })
        setStatus('error')
      }
      return
    }
    const suffix = writingTask.status === 'outcome_unknown' ? '请求状态尚未确认。' : ''
    const failureMessage = writingTask.failure?.message
      ?? '未生成写作反馈，作文草稿已保留，你可以重新生成。'
    setError({
      // Preserve the coordinator's purpose-specific explanation. Deep image
      // failures must tell the learner whether the two quota units were
      // refunded instead of collapsing into a generic retry message.
      message: [failureMessage, suffix].filter(Boolean).join(' '),
      code: writingTask.failure?.code ?? 'UNKNOWN',
    })
    setStatus('error')
    if (taskKey) learnerAiTaskCoordinator.clearTerminalTask(taskKey)
  }, [examId, kaoyanTask, taskKey, writingTask])

  const clearDraft = () => {
    if (!draftStorageKey) return
    try {
      localStorage.removeItem(draftStorageKey)
    } catch {
      // The saved artifact is already durable; a stale editor draft is harmless.
    }
  }

  const validateBeforeGenerate = (): string | null => {
    if (effectiveDeepAnalysis) {
      if (promptInputMode === 'text' && !promptText.trim()) return '请填写完整写作题目。'
      if (promptInputMode === 'image' && !promptImage) return '请先上传一张清晰、完整的题目图片。'
      if (preparingImage) return '题目图片仍在处理中，请稍候。'
    } else {
      if (!bookNumber.trim()) return '请填写剑雅书号。'
      if (!testNumber.trim()) return '请填写 Test。'
    }
    if (!essayText.trim()) return '请先粘贴或输入作文正文。'
    if (!effectiveDeepAnalysis) {
      const parsedBookNumber = Number(bookNumber)
      if (!Number.isInteger(parsedBookNumber) || parsedBookNumber < 1 || parsedBookNumber > 99) {
        return '剑雅书号请填写 1 到 99 的整数。'
      }
      const parsedTestNumber = Number(testNumber)
      if (!Number.isInteger(parsedTestNumber) || parsedTestNumber < 1 || parsedTestNumber > 4) {
        return 'Test 请填写 1 到 4 的整数。'
      }
    }
    if (essayText.length > 12_000) return '作文内容过长，请控制在 12,000 个字符以内。'
    return null
  }

  const handleGenerate = () => {
    if (access.status === 'locked' || !scopeKey || !taskKey) {
      setError({ message: '请先确认这台设备的账号归属。', code: 'ARTIFACT_ACCESS_LOCKED' })
      setStatus('error')
      return
    }
    if (quotaAction.blocked) {
      setError({
        message: quotaAction.reason === 'loading'
          ? '正在读取共享 AI 额度，请稍候。'
          : effectiveDeepAnalysis && quotaState.quota?.remainingRequests === 1
            ? '带图片/深度分析需要 2 个共享点数，当前只剩 1 点。你仍可改用文字题目。'
            : '本周期共享 AI 额度不足，请在重置后再试。',
        code: 'AI_QUOTA_UNAVAILABLE',
      })
      setStatus('error')
      return
    }
    const inputError = validateBeforeGenerate()
    if (inputError) {
      setError({ message: inputError, code: 'INPUT_INVALID' })
      setStatus('error')
      return
    }

    const wireTarget = isKaoyan ? mapKaoyanTaskToWire(kaoyanTask) : { module, task }
    const preparedPromptText = isKaoyan && promptInputMode === 'text'
      ? decorateKaoyanPromptText(examId, kaoyanTask, promptText)
      : promptText

    let submission: WritingSubmission
    try {
      submission = effectiveDeepAnalysis
        ? createWritingSubmissionV4({
            module: wireTarget.module,
            task: wireTarget.task,
            promptSource: promptInputMode === 'image' && promptImage
              ? {
                  kind: 'image',
                  mediaType: promptImage.mediaType,
                  dataUrl: promptImage.dataUrl,
                  byteLength: promptImage.byteLength,
                }
              : { kind: 'text', text: preparedPromptText, origin: 'typed' },
            essayText,
          })
        : createWritingSubmissionV3({
            module,
            task,
            sourceReference: {
              collection: 'cambridge_ielts',
              bookNumber: Number(bookNumber),
              testNumber: Number(testNumber),
            },
            essayText,
          })
    } catch {
      setError({
        message: isKaoyan ? '请检查题目与作文内容后再试。' : '请检查剑雅书号、Test 和作文内容后再试。',
        code: 'SUBMISSION_INVALID',
      })
      setStatus('error')
      return
    }

    const snapshot = buildWritingContextSnapshot(submission)
    setStatus('generating')
    setPreview(null)
    setSavedRecordId(null)
    setError(null)

    void learnerAiTaskCoordinator.start({
      key: taskKey,
      purpose: 'writing_feedback',
      scopeKey,
      label: isKaoyan
        ? `${activeKaoyanPreset?.shortName ?? '考研'}写作批改`
        : effectiveDeepAnalysis ? '写作深度分析' : '写作反馈',
      returnPath: '/exam/writing',
      context: { submission, snapshot, examId, kaoyanTask } satisfies WritingTaskContext,
      request: {
        purpose: 'writing_feedback',
        snapshot,
        // The complete writing request lives in the purpose-scoped snapshot.
        // Managed wire keeps userInput empty so no second instruction channel
        // can contradict the submission contract.
        userInput: '',
      },
      onSuccess: (result) => {
        try {
          parseWritingFeedbackV2(result.content, submission)
        } catch {
          throw new AiGatewayError('INVALID_RESPONSE', '未生成写作反馈，作文草稿已保留，你可以重新生成。', true)
        }
      },
    })
  }

  const handlePromptImage = async (file: File | null) => {
    if (!file) return
    setPreparingImage(true)
    setPromptImage(null)
    setError(null)
    try {
      setPromptImage(await prepareWritingPromptImage(file))
    } catch (imageError) {
      setError({
        message: imageError instanceof Error ? imageError.message : '无法处理这张题目图片。',
        code: 'PROMPT_IMAGE_INVALID',
      })
      setStatus('error')
    } finally {
      setPreparingImage(false)
    }
  }

  const handleCancel = () => {
    if (!taskKey) return
    learnerAiTaskCoordinator.stopWaiting(taskKey)
  }

  const handleSave = () => {
    if (!preview || access.status !== 'ready') {
      setError({ message: '当前账号状态无法安全保存这份报告，请先处理账号归属。', code: 'ARTIFACT_ACCESS_LOCKED' })
      return
    }
    setStatus('saving')
    setError(null)
    try {
      const artifact = saveWritingFeedback({
        recordId: preview.providerArtifactId ?? `writing-${preview.snapshot.snapshotId}`,
        providerArtifactId: preview.providerArtifactId,
        runId: preview.runId,
        snapshotId: preview.snapshot.snapshotId,
        contextHash: preview.contextHash,
        promptVersion: preview.submission.schemaVersion === 4
          ? 'writing-feedback-v4-deep'
          : 'writing-feedback-v3-reference',
        rubricVersion: preview.feedback.rubricVersion,
        createdAt: preview.generatedAt,
        dataAsOf: preview.dataAsOf,
        source: preview.source,
        warnings: preview.warnings,
        submission: preview.submission,
        feedback: preview.feedback,
      }, access)
      setSavedRecordId(artifact.recordId)
      clearDraft()
      setStatus('saved')
      if (taskKey) learnerAiTaskCoordinator.clearTerminalTask(taskKey)
    } catch {
      setError({
        message: '报告已经生成，但没有成功写入当前设备。你可以重试保存或先导出 Markdown。',
        code: 'LOCAL_SAVE_FAILED',
      })
      setStatus('preview')
    }
  }

  const handleExport = () => {
    if (!preview) return
    const taskLabel = `${preview.submission.module}-${preview.submission.task}`
    const portableReport = createWritingFeedbackArtifactV2({
      recordId: preview.providerArtifactId ?? `writing-${preview.snapshot.snapshotId}`,
      providerArtifactId: preview.providerArtifactId,
      runId: preview.runId,
      snapshotId: preview.snapshot.snapshotId,
      contextHash: preview.contextHash,
      promptVersion: preview.submission.schemaVersion === 4
        ? 'writing-feedback-v4-deep'
        : 'writing-feedback-v3-reference',
      createdAt: preview.generatedAt,
      savedAt: preview.generatedAt,
      dataAsOf: preview.dataAsOf,
      source: preview.source,
      warnings: preview.warnings,
      submission: preview.submission,
      feedback: preview.feedback,
    }, { status: 'ready', mode: 'device' })
    downloadMarkdown(
      `lexi-writing-${safeFilePart(taskLabel)}-${new Date().toISOString().slice(0, 10)}.md`,
      aiArtifactToMarkdown(portableReport),
    )
  }

  const returnToEditor = () => {
    if (taskKey) learnerAiTaskCoordinator.clearTerminalTask(taskKey)
    setPreview(null)
    setSavedRecordId(null)
    setError(null)
    setStatus('editing')
  }

  if (preview && (status === 'preview' || status === 'saving' || status === 'saved')) {
    return (
      <div className="space-y-5" aria-live="polite">
        <div className="space-y-5">
          <AiQuotaNotice purpose="writing_feedback" active={quotaActive} costUnits={preview.submission.schemaVersion === 4 ? 2 : 1} className="text-sm" />
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/25 px-3 py-2.5">
            <Button type="button" variant="ghost" size="sm" onClick={returnToEditor} disabled={status === 'saving'}>
              <ArrowLeft className="size-4" aria-hidden="true" />
              修改作文
            </Button>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="secondary" className="text-sm">英文 {preview.submission.wordCount} 词</Badge>
              {status === 'saved' && <Badge className="gap-1"><CheckCircle2 className="size-3" />已保存</Badge>}
            </div>
          </div>

          <WritingFeedbackContent
            submission={preview.submission}
            feedback={preview.feedback}
            overallBand={preview.overallBand}
          />

          {isKaoyanExamId(preview.examId) && (() => {
            const preset = WRITING_EXAM_PRESETS[preview.examId]
            const taskMeta = preset.tasks![preview.kaoyanTask]
            const convertedScore = convertBandToKaoyanScore(preview.overallBand, taskMeta.maxScore)
            return convertedScore === null ? null : (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/25 bg-primary/[0.05] px-4 py-3 text-sm">
                <div>
                  <p className="font-semibold text-foreground">{preset.name} · {taskMeta.label} 参考折算分</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">基于 AI 四维评估按比例折算，仅供参考。</p>
                </div>
                <span className="text-lg font-bold tabular-nums text-primary">
                  {Number.isInteger(convertedScore) ? convertedScore : convertedScore.toFixed(1)} / {taskMeta.maxScore} 分
                </span>
              </div>
            )
          })()}

          <WritingRevisionCoach
            submission={preview.submission}
            feedback={preview.feedback}
            contextHash={preview.contextHash}
            quotaActive={quotaActive}
          />

          {preview.warnings.length > 0 && (
            <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-3 py-2.5 text-sm leading-6 text-muted-foreground">
              {preview.warnings.map((warning) => <p key={warning}>· {warning}</p>)}
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-destructive/25 bg-destructive/5 px-3 py-2.5" role="alert">
              <p className="text-sm text-destructive">{error.message}</p>
              <details className="mt-2 text-sm text-muted-foreground">
                <summary className="cursor-pointer">技术详情</summary>
                <p className="mt-1">错误代码：{error.code ?? 'UNKNOWN'}</p>
              </details>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border/70 bg-card/95 p-3.5 sm:p-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={handleExport} className="w-full sm:w-auto">
              <Download className="size-4" aria-hidden="true" />
              导出 Markdown
            </Button>
            <Button type="button" onClick={handleSave} disabled={status === 'saving' || status === 'saved'} className="w-full sm:w-auto">
              {status === 'saving' ? <AILoadingState text="保存中" /> : <Save className="size-4" aria-hidden="true" />}
              {status === 'saving' ? '保存中…' : status === 'saved' ? '已保存到 AI 内容库' : '保存报告'}
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4" aria-busy={status === 'generating'}>
      <div className="space-y-4">
        <AiQuotaNotice
          purpose="writing_feedback"
          active={quotaActive}
          pending={status === 'generating'}
          costUnits={effectiveDeepAnalysis ? 2 : 1}
          onStateChange={setQuotaState}
          className="text-sm"
        />
        {access.status === 'locked' && (
        <div className="flex flex-col gap-3 rounded-xl border border-amber-500/25 bg-amber-500/5 p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-base font-semibold">请先确认这台设备的账号归属</p>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">确认后即可生成并保存写作反馈。</p>
          </div>
          <Button type="button" size="sm" onClick={(event) => openAccountDialog(event.currentTarget)}>
            <ShieldCheck className="size-4" aria-hidden="true" />
            查看账号状态
          </Button>
        </div>
        )}

        <section className="space-y-4 rounded-xl border border-border/70 bg-muted/[0.18] p-3.5 sm:p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-foreground">本次作文</h3>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              {isKaoyan
                ? '粘贴真题文字或上传图画 / 图表图片，按考研写作标准生成诊断与参考折算分。'
                : deepAnalysis
                  ? '提供完整题目，生成更深入的论证、语言模式与重写报告。'
                  : '选择题型，填入剑雅书号与 Test；无需再粘贴题目。'}
            </p>
          </div>
          <Badge variant="outline" className="border-primary/25 bg-primary/5 text-sm font-medium text-primary">
            {isKaoyan ? activeKaoyanPreset?.name : deepAnalysis ? '深度分析' : '题目参考'}
          </Badge>
        </div>

        {availableExamIds.length > 1 && (
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-foreground">
              {workspaceConfig.profileId === 'kaoyan' ? '考研科目' : '批改标准'}
            </legend>
            <div className={cn('grid gap-2', availableExamIds.length === 2 ? 'grid-cols-2' : 'grid-cols-3')}>
              {availableExamIds.map((id) => {
                const preset = WRITING_EXAM_PRESETS[id]
                const isSelected = examId === id
                return (
                  <Button
                    key={id}
                    type="button"
                    size="sm"
                    variant={isSelected ? 'default' : 'outline'}
                    disabled={inputLocked}
                    aria-pressed={isSelected}
                    onClick={() => setExamId(id)}
                    className="text-xs sm:text-sm"
                  >
                    {workspaceConfig.profileId === 'kaoyan' ? preset.name : preset.shortName}
                  </Button>
                )
              })}
            </div>
          </fieldset>
        )}

        {!isKaoyan && (
          <label className={cn(
            'flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 transition-colors',
            deepAnalysis ? 'border-primary/30 bg-primary/[0.045]' : 'border-border/70 bg-background/70',
            inputLocked && 'cursor-not-allowed opacity-60',
          )}>
            <Checkbox
              checked={deepAnalysis}
              disabled={inputLocked}
              onCheckedChange={(checked) => setDeepAnalysis(checked === true)}
              aria-label="启用深度分析"
              className="mt-1"
            />
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-foreground">启用深度分析</span>
              <span className="mt-0.5 block text-sm leading-6 text-muted-foreground">使用完整题目生成更深入的报告；带图片时每次消耗 2 个共享点数。</span>
            </span>
          </label>
        )}

        {isKaoyan && activeKaoyanPreset?.tasks ? (
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-foreground">写作任务</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {(['partA', 'partB'] as const).map((taskId) => {
                const meta = activeKaoyanPreset.tasks![taskId]
                const isSelected = kaoyanTask === taskId
                return (
                  <Button
                    key={taskId}
                    type="button"
                    size="sm"
                    variant={isSelected ? 'secondary' : 'outline'}
                    disabled={inputLocked}
                    aria-pressed={isSelected}
                    onClick={() => setKaoyanTask(taskId)}
                    className="justify-between"
                  >
                    <span className="flex items-center gap-1.5">
                      <FileText className="size-4" aria-hidden="true" />
                      {meta.label}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {meta.maxScore} 分 · {meta.minWords} 词
                    </span>
                  </Button>
                )
              })}
            </div>
          </fieldset>
        ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-foreground">考试类型</legend>
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                size="sm"
                variant={module === 'academic' ? 'default' : 'outline'}
                onClick={() => setModule('academic')}
                disabled={inputLocked}
              >
                Academic
              </Button>
              <Button
                type="button"
                size="sm"
                variant={module === 'general_training' ? 'default' : 'outline'}
                onClick={() => setModule('general_training')}
                disabled={inputLocked}
              >
                General Training
              </Button>
            </div>
          </fieldset>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-foreground">写作任务</legend>
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                size="sm"
                variant={task === 'task1' ? 'secondary' : 'outline'}
                onClick={() => setTask('task1')}
                disabled={inputLocked}
              >
                <FileText className="size-4" aria-hidden="true" />Task 1
              </Button>
              <Button
                type="button"
                size="sm"
                variant={task === 'task2' ? 'secondary' : 'outline'}
                onClick={() => setTask('task2')}
                disabled={inputLocked}
              >
                <FileText className="size-4" aria-hidden="true" />Task 2
              </Button>
            </div>
          </fieldset>
        </div>
        )}
        {!effectiveDeepAnalysis ? <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1.5">
            <Label htmlFor="writing-cambridge-book" className="text-sm">剑雅书号</Label>
            <Input
              id="writing-cambridge-book"
              type="number"
              inputMode="numeric"
              min={1}
              max={99}
              step={1}
              value={bookNumber}
              onChange={(event) => setBookNumber(event.target.value)}
              disabled={inputLocked}
              placeholder="例如 19"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="writing-cambridge-test" className="text-sm">Test</Label>
            <Input
              id="writing-cambridge-test"
              type="number"
              inputMode="numeric"
              min={1}
              max={4}
              step={1}
              value={testNumber}
              onChange={(event) => setTestNumber(event.target.value)}
              disabled={inputLocked}
              placeholder="例如 2"
            />
          </div>
        </div> : (
          <div className="space-y-3 rounded-xl border border-primary/15 bg-background/75 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-foreground">完整写作题目</p>
                <p className="mt-0.5 text-sm text-muted-foreground">选择输入文字，或上传包含完整题目与材料的图片。</p>
              </div>
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
                <Button type="button" size="sm" variant={promptInputMode === 'text' ? 'secondary' : 'ghost'} onClick={() => setPromptInputMode('text')} disabled={inputLocked}>文字</Button>
                <Button type="button" size="sm" variant={promptInputMode === 'image' ? 'secondary' : 'ghost'} onClick={() => setPromptInputMode('image')} disabled={inputLocked}>图片</Button>
              </div>
            </div>
            {promptInputMode === 'text' ? (
              <div className="space-y-1.5">
                <Label htmlFor="writing-deep-prompt" className="sr-only">完整写作题目</Label>
                <Textarea
                  id="writing-deep-prompt"
                  value={promptText}
                  onChange={(event) => setPromptText(event.target.value)}
                  disabled={inputLocked}
                  maxLength={4_000}
                  rows={5}
                  className="min-h-28 resize-y text-sm leading-6"
                  placeholder={
                    activeKaoyanTaskMeta
                      ? activeKaoyanTaskMeta.promptPlaceholder
                      : '粘贴完整题目；Academic Task 1 请尽量包含图表中的关键数据或说明…'
                  }
                />
                <p className="text-xs text-muted-foreground">{promptText.length.toLocaleString()} / 4,000 字符</p>
              </div>
            ) : (
              <div className="space-y-2">
                {promptImage ? (
                  <div className="flex min-w-0 items-center gap-3 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.04] px-3 py-2.5">
                    <ImageIcon className="size-5 shrink-0 text-emerald-600" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">{promptImage.fileName}</p>
                      <p className="text-xs text-muted-foreground">{promptImage.width} × {promptImage.height} · {Math.ceil(promptImage.byteLength / 1024)} KB · 仅本次请求</p>
                    </div>
                    <Button type="button" variant="ghost" size="icon-sm" onClick={() => setPromptImage(null)} disabled={inputLocked} aria-label="移除题目图片"><X className="size-4" /></Button>
                  </div>
                ) : (
                  <label className={cn(
                    'flex min-h-24 w-full cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-border bg-muted/25 px-4 py-3 text-center transition-colors hover:border-primary/40 hover:bg-primary/[0.025]',
                    inputLocked && 'cursor-not-allowed opacity-60',
                  )}>
                    {preparingImage ? <AILoadingState text="正在压缩题目图片" /> : <ImageIcon className="size-6 text-primary" aria-hidden="true" />}
                    <span className="mt-1.5 text-sm font-medium text-foreground">{preparingImage ? '正在处理…' : '选择 JPG、PNG 或 WebP 图片'}</span>
                    <span className="mt-1 text-xs text-muted-foreground">原图不超过 10 MB，发送前会压缩到 600 KB 内</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      disabled={inputLocked || preparingImage}
                      onClick={(event) => { event.currentTarget.value = '' }}
                      onChange={(event) => { void handlePromptImage(event.target.files?.[0] ?? null) }}
                    />
                  </label>
                )}
                <p className="text-xs leading-5 text-muted-foreground">图片只随本次分析发送。识别失败会立即提示，并退还本次占用的 2 个额度单位。</p>
              </div>
            )}
          </div>
        )}
        {!effectiveDeepAnalysis && needsTaskOneMaterial && (
          <div className="flex items-start gap-2 rounded-lg bg-amber-500/5 px-3 py-2.5 text-sm leading-6 text-amber-800 dark:text-amber-200">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>未提供原图，Task Achievement 仅供参考；本次会重点反馈语言、结构和表达。</p>
          </div>
        )}
        </section>

        <section className="space-y-3 rounded-xl border border-border/70 p-3.5 sm:p-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <Label htmlFor="writing-essay" className="text-base font-semibold">作文正文</Label>
            <p className="mt-1 text-sm text-muted-foreground">粘贴或直接输入你的英文作文。</p>
          </div>
          <span className={cn('shrink-0 text-sm font-medium tabular-nums', belowMinimum ? 'text-amber-700 dark:text-amber-300' : 'text-muted-foreground')}>
            {wordCount} 词
          </span>
        </div>
        <Textarea
          id="writing-essay"
          value={essayText}
          onChange={(event) => setEssayText(event.target.value)}
          disabled={inputLocked}
          maxLength={12_000}
          rows={10}
          className="min-h-56 resize-y font-mono text-sm leading-6"
          placeholder="粘贴或输入你的英文作文…"
        />
        <p className={cn('text-sm leading-6', belowMinimum ? 'text-amber-700 dark:text-amber-300' : 'text-muted-foreground')}>
          {activeKaoyanPreset && activeKaoyanTaskMeta
            ? belowMinimum
              ? `当前英文词数少于${activeKaoyanPreset.name}${activeKaoyanTaskMeta.shortLabel}的 ${minimumWords} 词建议要求；仍可批改，但报告会说明这一局限。`
              : `${activeKaoyanPreset.name}${activeKaoyanTaskMeta.shortLabel}建议不少于 ${minimumWords} 个英文词（满分 ${activeKaoyanTaskMeta.maxScore} 分）；中文不会计入英文词数。`
            : belowMinimum
              ? `当前英文词数少于 IELTS ${task === 'task1' ? 'Task 1' : 'Task 2'} 的 ${minimumWords} 词最低要求；仍可批改，但报告会说明这一局限。`
              : `IELTS ${task === 'task1' ? 'Task 1' : 'Task 2'} 建议不少于 ${minimumWords} 个英文词；中文不会计入英文词数。`}
        </p>
        </section>

        {error && (
          <div className="rounded-xl border border-destructive/25 bg-destructive/5 px-3 py-2.5" role="alert">
            <p className="text-sm text-destructive">{error.message}</p>
            <details className="mt-2 text-sm text-muted-foreground">
              <summary className="cursor-pointer">技术详情</summary>
              <p className="mt-1">错误代码：{error.code ?? 'UNKNOWN'}</p>
            </details>
          </div>
        )}

        {status === 'generating' && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-subject-writing-border bg-subject-writing-soft px-3.5 py-3" role="status" aria-live="polite">
            <div className="min-w-0 space-y-1">
              <AILoadingState text={writingTask?.status === 'stopping' ? '正在停止等待结果' : deepAnalysis ? '正在生成深度写作报告' : '正在生成写作反馈'} />
              <p className="text-sm leading-5 text-muted-foreground">
                {writingTask?.status === 'stopping'
                  ? '已停止等待，最终结果状态会在同步后显示。'
                  : deepAnalysis
                    ? '正在识别题目并分析论证与语言模式；作文草稿已保留。'
                    : '这次请求可能需要接近一分钟；作文草稿已保留。完成后会在这里显示结果。'}
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={handleCancel} disabled={writingTask?.status === 'stopping'}>
              <Square className="size-3" fill="currentColor" aria-hidden="true" />停止
            </Button>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-border/70 bg-card/95 p-3.5 sm:p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm leading-5 text-muted-foreground">{effectiveDeepAnalysis && promptInputMode === 'image' ? '题目图片与作文只用于本次分析，不保存原图。' : '题目与作文正文只用于本次批改。'}</p>
          <Button
            type="button"
            onClick={handleGenerate}
            disabled={status === 'generating' || access.status === 'locked' || quotaAction.blocked || preparingImage || !promptReady || !essayText.trim()}
            className="w-full shrink-0 bg-subject-writing text-white hover:bg-subject-writing/90 sm:w-auto"
          >
            {status === 'error' ? <RefreshCcw className="size-4" aria-hidden="true" /> : <Sparkles className="size-4" aria-hidden="true" />}
            {status === 'error' ? '重新生成' : effectiveDeepAnalysis ? '生成深度批改' : '生成写作反馈'}
          </Button>
        </div>
      </div>
    </div>
  )
}
