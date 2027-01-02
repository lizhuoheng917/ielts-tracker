import {
  ArrowUpRight,
  CircleHelp,
  ListTodo,
  Sparkles,
} from 'lucide-react'
import type { LexiCrossProductHandoffV1 } from '@/contracts/lexiCrossProduct'
import type { StudyPlan } from '@/lib/types'
import { cn } from '@/lib/utils'
import { AIChatPanel } from '@/components/ai/AIChatPanel'
import type { createCurrentLearningContext } from '@/ai/runtimeContext'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@/components/ui/popover'
import { WordsPlanReceiptStatus } from '@/features/words-plan-intent/WordsPlanReceiptStatus'
import {
  formatPlanSchedule,
  formatPlanTimeAndDuration,
  formatWeekDays,
  getPlanFrequency,
} from '@/pages/Plans.presentation'
import {
  FREQUENCY_LABELS,
  getCategoryBadgeClass,
} from './planConstants'
import { useWorkspaceConfig } from '@/features/workspace/useWorkspaceConfig'
import { getWorkspaceSubjectLabel } from '@/features/workspace/workspaceConfig'

export interface PlanDeleteDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  saving: boolean
  onConfirm: () => void
}

export function PlanDeleteDialog({
  open,
  onOpenChange,
  saving,
  onConfirm,
}: PlanDeleteDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>确认删除</DialogTitle>
          <DialogDescription>
            确定要删除这个学习计划吗？此操作不可撤销。
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex-col sm:flex-row gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="w-full sm:w-auto">
            取消
          </Button>
          <Button type="button" variant="destructive" onClick={onConfirm} disabled={saving} className="w-full sm:w-auto">
            {saving ? '正在删除…' : '删除'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export interface PlanAiGeneratorDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  aiDefaultRangeDays: number
  learningAnalysisCount: number
  includePriorAIArtifacts: boolean
  createPlanSnapshot: () => ReturnType<typeof createCurrentLearningContext>
}

export function PlanAiGeneratorDialog({
  open,
  onOpenChange,
  aiDefaultRangeDays,
  learningAnalysisCount,
  includePriorAIArtifacts,
  createPlanSnapshot,
}: PlanAiGeneratorDialogProps) {
  const workspaceConfig = useWorkspaceConfig()
  const labels = workspaceConfig.subjectLabels
  const coreLabelList = `${labels.reading}、${labels.listening}、${labels.writing}、${labels.speaking}`
  const showVocabHint = workspaceConfig.enabledModules.words
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90dvh] max-w-[calc(100vw-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(94vw,56rem)] md:h-[min(86dvh,54rem)]">
        <DialogHeader className="shrink-0 px-4 pt-4 pb-2 pr-12 md:pl-6 md:pr-12 md:pt-5">
          <div className="flex items-center gap-1.5">
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" aria-hidden="true" />
              AI 生成学习计划
            </DialogTitle>
            <Popover>
              <PopoverTrigger
                className="-my-2 inline-flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="查看 AI 计划生成说明"
              >
                <CircleHelp className="size-4" aria-hidden="true" />
              </PopoverTrigger>
              <PopoverContent
                align="start"
                side="bottom"
                className="w-[min(20rem,calc(100vw-2rem))] gap-3 p-3"
              >
                <PopoverHeader>
                  <PopoverTitle>生成说明</PopoverTitle>
                  <PopoverDescription className="leading-5">
                    每次发送时读取近 {aiDefaultRangeDays} 天的最新学习快照。这里仅生成非词汇类结构化草稿；词汇计划请前往词汇中心。请核对安排、日期和目标后再逐条加入。
                  </PopoverDescription>
                </PopoverHeader>
              </PopoverContent>
            </Popover>
          </div>
          <DialogDescription className="leading-5">
            {showVocabHint
              ? `AI 只生成${coreLabelList}或${labels.general}计划；词汇计划请使用词汇中心的专用生成方式。`
              : `AI 会结合你的近期记录生成${coreLabelList}或${labels.general}计划草稿。`}
          </DialogDescription>
        </DialogHeader>
        <div className="flex min-h-0 flex-1 flex-col px-4 pb-4 md:px-6 md:pb-6">
          <AIChatPanel
            createSnapshot={createPlanSnapshot}
            placeholder={`让 AI 安排${coreLabelList}或${labels.general}计划...`}
            chatContext="plans"
            quotaActive={open}
            suggestions={
              learningAnalysisCount > 0 && includePriorAIArtifacts
                ? [
                    '根据我的历史学习报告，分析薄弱项并生成针对性的学习计划',
                    `帮我制定一个为期四周的${labels.listening}提升计划`,
                    '根据我的基础，每天应该怎么安排学习？',
                    `我${labels.reading}比较弱，帮我设计一个${labels.reading}专项训练`,
                    '帮我规划周末的集中练习时间',
                  ]
                : [
                    `帮我制定一个为期四周的${labels.listening}提升计划`,
                    '根据我的基础，每天应该怎么安排学习？',
                    `我${labels.reading}比较弱，帮我设计一个${labels.reading}专项训练`,
                    '我想每天早上和晚上各安排一个任务',
                    '帮我规划周末的集中练习时间',
                  ]
            }
          />
        </div>
      </DialogContent>
    </Dialog>
  )
}

export interface PlanDetailDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  plan: StudyPlan | null
  receipt: LexiCrossProductHandoffV1 | undefined
  receiptLoading: boolean
  receiptError: string
  onRefreshReceipt: () => void
  onNavigateWordsHub: (planId: string) => void
}

export function PlanDetailDialog({
  open,
  onOpenChange,
  plan,
  receipt,
  receiptLoading,
  receiptError,
  onRefreshReceipt,
  onNavigateWordsHub,
}: PlanDetailDialogProps) {
  const workspaceConfig = useWorkspaceConfig()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85dvh] max-w-[calc(100vw-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(92vw,36rem)]">
        <DialogHeader className="shrink-0 border-b border-border px-4 py-4 pr-12 md:pl-6 md:pr-12">
          <DialogTitle className="flex items-center gap-2">
            <ListTodo className="h-5 w-5 text-primary" aria-hidden="true" />
            计划详情
          </DialogTitle>
        </DialogHeader>
        {plan && (
          <div className="min-h-0 space-y-3 overflow-y-auto px-4 py-4 md:px-6 md:py-5">
            <div>
              <h3 className="break-words text-base font-semibold">{plan.title}</h3>
              {plan.description && (
                <p className="mt-1 break-words text-sm leading-6 text-muted-foreground">{plan.description}</p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant="outline" className={cn('text-xs', getCategoryBadgeClass(plan.category))}>
                {getWorkspaceSubjectLabel(workspaceConfig, plan.category)}
              </Badge>
              <Badge variant="outline" className="text-xs">
                {FREQUENCY_LABELS[getPlanFrequency(plan)]}
              </Badge>
              {plan.targetCount && (
                <Badge variant="outline" className="text-xs">
                  {plan.category === 'vocabulary' ? `${plan.targetCount} 词` : `目标 ${plan.targetCount}`}
                </Badge>
              )}
              {plan.targetTime && (
                <Badge variant="outline" className="border-primary/25 bg-primary/10 text-xs text-primary">
                  {plan.targetTime}
                </Badge>
              )}
              {plan.targetDuration && (
                <Badge variant="outline" className="text-xs">
                  约 {plan.targetDuration} 分钟
                </Badge>
              )}
              {getPlanFrequency(plan) === 'weekly' && plan.weekDays && (
                <Badge variant="outline" className="text-xs">
                  {formatWeekDays(plan.weekDays)}
                </Badge>
              )}
            </div>
            <div className="rounded-lg border border-border bg-surface-subtle px-3 py-2.5 text-sm">
              <span className="text-muted-foreground">安排</span>
              <p className="mt-1 break-words font-medium">{formatPlanSchedule(plan)}</p>
              {(plan.targetTime || plan.targetDuration || plan.targetCount) && (
                <p className="mt-1 text-xs text-muted-foreground">{formatPlanTimeAndDuration(plan)}</p>
              )}
            </div>
            {plan.category === 'vocabulary' && (
              <div className="space-y-3 rounded-xl border border-primary/20 bg-primary/5 p-3.5">
                <WordsPlanReceiptStatus
                  receipt={receipt}
                  loading={receiptLoading}
                  error={receiptError}
                  onRefresh={onRefreshReceipt}
                />
                <div className="flex items-start gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                    <ArrowUpRight className="size-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-foreground">词汇计划由词汇中心管理</p>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">
                      此计划会作为 Tracker 侧的分析参考；建议、修改与发送都在词汇中心完成，Words 仍负责最终确认。
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="mt-3 w-full"
                  onClick={() => onNavigateWordsHub(plan.id)}
                >
                  在词汇中心管理
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                </Button>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
