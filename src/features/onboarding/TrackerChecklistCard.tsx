import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Circle,
  Sparkles,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Card, CardContent } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useTrackerOnboarding } from '@/features/onboarding/onboardingContext'
import { getTrackerChecklistState } from '@/features/onboarding/trackerOnboarding'
import { isLocalDate } from '@/lib/localDate'
import { cn } from '@/lib/utils'
import { usePlanStore } from '@/stores/planStore'
import { usePracticeStore } from '@/stores/practiceStore'
import { useSettingsStore } from '@/stores/settingsStore'
import { useTimerStore } from '@/stores/timerStore'
import { useWritingReportStore } from '@/stores/writingReportStore'

export function TrackerChecklistCard() {
  const { checklistDismissed, dismissChecklist } = useTrackerOnboarding()
  const examDate = useSettingsStore((state) => state.examDate)
  const setExamDate = useSettingsStore((state) => state.setExamDate)
  const planCount = usePlanStore((state) => state.plans.length)
  const timerRecordCount = useTimerStore((state) => state.records.length)
  const practiceRecordCount = usePracticeStore((state) => state.records.length)
  const writingReportCount = useWritingReportStore((state) => state.reports.length)

  const [examDialogOpen, setExamDialogOpen] = useState(false)
  const [examDateDraft, setExamDateDraft] = useState(examDate ?? '')

  const checklist = getTrackerChecklistState({
    hasExamDate: Boolean(examDate),
    planCount,
    timerRecordCount,
    practiceRecordCount,
    writingReportCount,
    dismissed: checklistDismissed,
  })

  if (!checklist.visible) return null

  const progressPercent = Math.round((checklist.completedCount / checklist.totalCount) * 100)

  const openExamDialog = () => {
    setExamDateDraft(examDate ?? '')
    setExamDialogOpen(true)
  }

  const handleSaveExamDate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = examDateDraft.trim()
    if (!trimmed || !isLocalDate(trimmed)) return
    setExamDate(trimmed)
    setExamDialogOpen(false)
  }

  return (
    <>
      <Card size="sm" className="border-primary/20 bg-primary/[0.03]" data-testid="tracker-onboarding-checklist">
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                <Sparkles className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold text-foreground">快速上手</h2>
                  <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-primary">
                    {checklist.completedCount} / {checklist.totalCount}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">完成这 3 步，即可开启完整备考节奏，完成后自动隐藏。</p>
              </div>
            </div>
            <Button type="button" variant="ghost" size="sm" onClick={dismissChecklist} className="shrink-0 text-xs text-muted-foreground">
              暂不显示
            </Button>
          </div>

          <div
            className="h-1.5 overflow-hidden rounded-full bg-primary/10"
            role="progressbar"
            aria-label="新手上手清单进度"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progressPercent}
          >
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          <ol className="space-y-2" aria-label="新手上手步骤">
            {checklist.steps.map((step, index) => (
              <li
                key={step.id}
                className={cn(
                  'flex flex-col gap-2.5 rounded-xl border px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between',
                  step.done
                    ? 'border-success-border bg-success-surface/60'
                    : step.active
                      ? 'border-primary/30 bg-background shadow-[0_1px_2px_rgb(0_0_0/0.03)]'
                      : 'border-border/80 bg-background/70',
                )}
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  <span className="mt-0.5 shrink-0" aria-hidden="true">
                    {step.done
                      ? <CheckCircle2 className="size-4.5 text-success" />
                      : <Circle className={cn('size-4.5', step.active ? 'text-primary' : 'text-muted-foreground/70')} />}
                  </span>
                  <div className="min-w-0">
                    <p
                      className={cn(
                        'text-sm font-medium leading-5',
                        step.done ? 'text-muted-foreground line-through' : 'text-foreground',
                      )}
                    >
                      {index + 1}. {step.label}
                    </p>
                    <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{step.description}</p>
                  </div>
                </div>

                {!step.done && (
                  <div className="flex shrink-0 flex-wrap items-center gap-2 pl-7 sm:pl-0">
                    {step.id === 'examDate' && (
                      <Button
                        type="button"
                        size="sm"
                        variant={step.active ? 'default' : 'outline'}
                        onClick={openExamDialog}
                      >
                        <CalendarDays aria-hidden="true" />
                        设置日期
                      </Button>
                    )}
                    {step.id === 'firstPlan' && (
                      <Link
                        to="/plans"
                        className={buttonVariants({
                          variant: step.active ? 'default' : 'outline',
                          size: 'sm',
                        })}
                      >
                        去创建
                        <ArrowRight aria-hidden="true" />
                      </Link>
                    )}
                    {step.id === 'firstPractice' && (
                      <>
                        <Link
                          to="/practice"
                          className={buttonVariants({
                            variant: step.active ? 'default' : 'outline',
                            size: 'sm',
                          })}
                        >
                          专注练习
                          <ArrowRight aria-hidden="true" />
                        </Link>
                        <Link
                          to="/exam/writing"
                          className={buttonVariants({
                            variant: 'ghost',
                            size: 'sm',
                          })}
                        >
                          AI 写作批改
                        </Link>
                      </>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      <Dialog open={examDialogOpen} onOpenChange={setExamDialogOpen}>
        <DialogContent className="max-w-[calc(100vw-2rem)] rounded-2xl sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarDays className="size-4.5 text-primary" aria-hidden="true" />
              设定目标考试日期
            </DialogTitle>
            <DialogDescription>设定后首页会自动显示考试倒计时与备考进度。</DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={handleSaveExamDate}>
            <div className="space-y-2">
              <Label htmlFor="checklist-exam-date">考试日期</Label>
              <Input
                id="checklist-exam-date"
                type="date"
                value={examDateDraft}
                onChange={(event) => setExamDateDraft(event.target.value)}
                required
                autoFocus
                className="h-11"
              />
            </div>
            <DialogFooter className="flex-row justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setExamDialogOpen(false)}>
                取消
              </Button>
              <Button type="submit" disabled={!examDateDraft.trim()}>
                保存日期
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
