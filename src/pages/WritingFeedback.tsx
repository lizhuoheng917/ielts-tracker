import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Sparkles } from 'lucide-react'

import {
  learnerAiTaskCoordinator,
  learnerAiTaskKey,
  learnerAiTaskScopeKey,
  useLearnerAiTaskState,
} from '@/ai/learnerAiTaskCoordinator'
import { useAiArtifactAccess } from '@/ai/useAiArtifactAccess'
import { WritingCorrection, type WritingWorkspaceState } from '@/components/ai/WritingCorrection'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

import { useWorkspaceConfig } from '@/features/workspace/useWorkspaceConfig'
import { getWritingFeedbackTabType } from '@/features/workspace/writingRubric'

export default function WritingFeedback() {
  const workspaceConfig = useWorkspaceConfig()
  const returnToExamPath = `/exam?tab=${getWritingFeedbackTabType(workspaceConfig)}`
  const navigate = useNavigate()
  const artifactAccess = useAiArtifactAccess()
  const scopeKey = learnerAiTaskScopeKey(artifactAccess)
  const writingTaskKey = scopeKey
    ? learnerAiTaskKey('writing_feedback', scopeKey, 'practice-writing')
    : null
  const { openRequestedTaskKey } = useLearnerAiTaskState()

  const [writingWorkspaceState, setWritingWorkspaceState] = useState<WritingWorkspaceState>({
    generating: false,
    hasUnsavedResult: false,
  })
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false)

  useEffect(() => {
    if (!writingTaskKey || openRequestedTaskKey !== writingTaskKey) return
    learnerAiTaskCoordinator.consumeOpenRequest(writingTaskKey)
  }, [openRequestedTaskKey, writingTaskKey])

  const handleExit = () => {
    if (writingWorkspaceState.hasUnsavedResult) {
      setExitConfirmOpen(true)
      return
    }
    navigate(returnToExamPath)
  }

  return (
    <div className="space-y-4 md:space-y-5">
      <header className="space-y-3 border-b border-border/70 pb-4">
        <Button type="button" variant="outline" size="sm" onClick={handleExit}>
          <ArrowLeft className="size-4" aria-hidden="true" />
          返回模考记录
        </Button>
        <div className="space-y-1">
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight sm:text-2xl">
            <Sparkles className="size-5 text-amber-500" aria-hidden="true" />
            {workspaceConfig.profileId === 'ielts'
              ? 'IELTS 写作反馈'
              : workspaceConfig.profileId === 'kaoyan'
                ? '考研英语写作批改'
                : 'AI 写作批改'}
          </h1>
          <p className="text-sm leading-6 text-muted-foreground">
            {workspaceConfig.profileId === 'ielts'
              ? '提供题目信息与作文；深度分析会逐项核对具体题目要求。'
              : workspaceConfig.profileId === 'kaoyan'
                ? '支持考研英语一 / 英语二大小作文批改，提供逐项诊断、参考折算分与逐句润色。'
                : '选择考试标准并提交题目与作文，获取逐项诊断与逐句润色。'}
          </p>
        </div>
      </header>

      <WritingCorrection
        onWorkspaceStateChange={setWritingWorkspaceState}
        quotaActive
      />

      <Dialog open={exitConfirmOpen} onOpenChange={setExitConfirmOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>放弃未保存的写作报告？</DialogTitle>
            <DialogDescription>
              这份 AI 反馈还没有保存。离开后反馈会丢失，但题目和作文草稿仍会保留。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setExitConfirmOpen(false)}>
              继续查看
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                setExitConfirmOpen(false)
                if (writingTaskKey) learnerAiTaskCoordinator.clearTerminalTask(writingTaskKey)
                setWritingWorkspaceState({ generating: false, hasUnsavedResult: false })
                navigate(returnToExamPath)
              }}
            >
              放弃并返回
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
