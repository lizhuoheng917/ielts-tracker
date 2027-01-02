import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, Repeat2 } from 'lucide-react'
import type { PlanExecution, StudyPlan } from '@/lib/types'
import { usePlanStore } from '@/stores/planStore'
import { cn } from '@/lib/utils'
import { isLocalDate } from '@/lib/localDate'
import {
  isPlanCenterCreationCategory,
  PLAN_CENTER_CREATION_CATEGORIES,
} from '@/lib/planOwnership'
import {
  setTrackerContentCloudLocation,
  trackerContentCloudMode,
  type TrackerContentCloudMode,
} from '@/sync/trackerContentCloudPolicy'
import { ContentCloudLocationField } from '@/components/sync/ContentCloudLocationField'
import { Button } from '@/components/ui/button'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import {
  getPlanFrequency,
  getPlanScheduleFields,
} from '@/pages/Plans.presentation'
import {
  FREQUENCY_LABELS,
  WEEKDAY_OPTIONS,
  type FormPlanFrequency,
} from './planConstants'
import { useWorkspaceConfig } from '@/features/workspace/useWorkspaceConfig'
import { getWorkspaceSubjectLabel } from '@/features/workspace/workspaceConfig'

export interface PlanFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  editingPlan: StudyPlan | null
  today: string
  executions: PlanExecution[]
  onMutationError: (message: string) => void
  onNavigateWords: () => void
}

export function PlanFormDialog({
  open,
  onOpenChange,
  editingPlan,
  today,
  executions,
  onMutationError,
  onNavigateWords,
}: PlanFormDialogProps) {
  const addPlan = usePlanStore((s) => s.addPlan)
  const updatePlan = usePlanStore((s) => s.updatePlan)

  const editingId = editingPlan?.id ?? null
  const [formTitle, setFormTitle] = useState('')
  const [formDescription, setFormDescription] = useState('')
  const workspaceConfig = useWorkspaceConfig()
  const [formCategory, setFormCategory] = useState<string>('general')
  const [formFreq, setFormFreq] = useState<FormPlanFrequency>('once')
  const [formWeekDays, setFormWeekDays] = useState<number[]>([])
  const [formScheduledDate, setFormScheduledDate] = useState('')
  const [formStartDate, setFormStartDate] = useState('')
  const [formEndDate, setFormEndDate] = useState('')
  const [formTime, setFormTime] = useState('')
  const [formDuration, setFormDuration] = useState('')
  const [formActive, setFormActive] = useState(true)
  const [formCloudMode, setFormCloudMode] = useState<TrackerContentCloudMode>('local')
  const [editingLegacyCustomFrequency, setEditingLegacyCustomFrequency] = useState(false)
  const [formSaving, setFormSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    if (!editingPlan) {
      setEditingLegacyCustomFrequency(false)
      setFormTitle('')
      setFormDescription('')
      setFormCategory('general')
      setFormFreq('once')
      setFormWeekDays([])
      setFormScheduledDate(today)
      setFormStartDate(today)
      setFormEndDate('')
      setFormTime('')
      setFormDuration('')
      setFormActive(true)
      setFormCloudMode('local')
      return
    }
    const planFrequency = getPlanFrequency(editingPlan)
    const { scheduledDate, startDate, endDate } = getPlanScheduleFields(editingPlan)
    setEditingLegacyCustomFrequency(planFrequency === 'custom')
    setFormTitle(editingPlan.title)
    setFormDescription(editingPlan.description || '')
    setFormCategory(editingPlan.category)
    setFormFreq(planFrequency)
    setFormWeekDays(editingPlan.weekDays || [])
    setFormScheduledDate(scheduledDate || today)
    setFormStartDate(startDate || today)
    setFormEndDate(endDate || '')
    setFormTime(editingPlan.targetTime || '')
    setFormDuration(editingPlan.targetDuration ? String(editingPlan.targetDuration) : '')
    setFormActive(editingPlan.isActive)
    setFormCloudMode(trackerContentCloudMode({ entityKind: 'study_plan', entityId: editingPlan.id }))
  }, [open, editingPlan, today])

  const formPlanExecutionIds = useMemo(
    () => editingId
      ? executions.filter((execution) => execution.planId === editingId).map((execution) => execution.id)
      : [],
    [editingId, executions],
  )
  const formWeekDaysMissing = formFreq === 'weekly' && formWeekDays.length === 0
  const formScheduleSelectionMissing = formFreq === 'custom'
  const formScheduledDateMissing = formFreq === 'once' && !isLocalDate(formScheduledDate)
  const formStartDateMissing =
    (formFreq === 'daily' || formFreq === 'weekly')
    && !isLocalDate(formStartDate)
  const formDateRangeInvalid =
    (formFreq === 'daily' || formFreq === 'weekly')
    && isLocalDate(formStartDate)
    && isLocalDate(formEndDate)
    && formEndDate < formStartDate
  const parsedFormDuration = formDuration.trim() === '' ? undefined : Number(formDuration)
  const formDurationInvalid =
    parsedFormDuration !== undefined
    && (!Number.isInteger(parsedFormDuration) || parsedFormDuration <= 0 || parsedFormDuration > 1_440)
  const formHasSchedulingError =
    formScheduleSelectionMissing
    || formScheduledDateMissing
    || formStartDateMissing
    || formDateRangeInvalid
    || formWeekDaysMissing
    || formDurationInvalid
  const formErrorDescription = [
    formScheduleSelectionMissing ? 'plan-form-type-error' : null,
    formScheduledDateMissing ? 'plan-form-date-error' : null,
    formStartDateMissing || formDateRangeInvalid ? 'plan-form-range-error' : null,
    formWeekDaysMissing ? 'plan-form-weekdays-error' : null,
    formDurationInvalid ? 'plan-form-duration-error' : null,
  ].filter(Boolean).join(' ') || undefined

  const handleSave = async () => {
    if (!formTitle.trim() || formHasSchedulingError || formSaving) return
    if (!isPlanCenterCreationCategory(formCategory)) {
      onMutationError('词汇计划请前往词汇中心创建和管理。')
      return
    }
    const data = {
      title: formTitle.trim(),
      description: formDescription.trim() || undefined,
      category: formCategory,
      frequency: formFreq,
      scheduledDate: formFreq === 'once' ? formScheduledDate : undefined,
      startDate: formFreq === 'daily' || formFreq === 'weekly' ? formStartDate : undefined,
      endDate: formFreq === 'daily' || formFreq === 'weekly' ? formEndDate || undefined : undefined,
      weekDays: formFreq === 'weekly' ? formWeekDays : undefined,
      targetTime: formTime || undefined,
      targetDuration: parsedFormDuration,
      isActive: formActive,
    }
    setFormSaving(true)
    onMutationError('')
    try {
      const result = editingId
        ? await updatePlan(editingId, data)
        : await addPlan(data)
      if (result.status === 'applied' || result.status === 'duplicate') {
        const targetId = result.targetId ?? editingId
        if (targetId) {
          setTrackerContentCloudLocation({
            entityKind: 'study_plan',
            entityId: targetId,
            mode: formCloudMode,
          })
        }
        onOpenChange(false)
      } else {
        onMutationError(result.error?.message || '计划暂时无法保存，请重试。')
      }
    } finally {
      setFormSaving(false)
    }
  }

  const toggleWeekDay = (day: number) => {
    setFormWeekDays((previous) => {
      const next = previous.includes(day)
        ? previous.filter((value) => value !== day)
        : [...previous, day]
      return WEEKDAY_OPTIONS.map((option) => option.value).filter((value) => next.includes(value))
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90dvh] max-w-[calc(100vw-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(92vw,42rem)] md:h-[min(88dvh,52rem)]">
        <DialogHeader className="shrink-0 border-b border-border px-4 py-4 pr-12 md:pl-6 md:pr-12">
          <DialogTitle>{editingId ? '编辑计划' : '添加计划'}</DialogTitle>
          <DialogDescription>
            {editingId ? '调整任务的安排方式、时间与学习目标' : '先选择单次任务或重复计划，再补全安排'}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 md:px-6 md:py-5">
          <div className="space-y-5">
            {editingLegacyCustomFrequency && (
              <p
                className="rounded-lg border border-warning-border bg-warning-surface px-3 py-2 text-sm leading-5 text-warning-foreground"
                role="status"
              >
                这是旧版“自定义”计划，尚无明确日程。请重新选择单次任务或重复计划后再保存。
              </p>
            )}

            <section className="space-y-2" aria-labelledby="plan-form-type-label">
              <span id="plan-form-type-label" className="block text-sm font-medium">计划类型</span>
              <div
                className="grid grid-cols-1 gap-2 sm:grid-cols-2"
                role="group"
                aria-labelledby="plan-form-type-label"
                aria-describedby={formScheduleSelectionMissing ? 'plan-form-type-error' : undefined}
                aria-invalid={formScheduleSelectionMissing}
              >
                <button
                  type="button"
                  onClick={() => setFormFreq('once')}
                  aria-pressed={formFreq === 'once'}
                  className={cn(
                    'flex min-h-20 items-start gap-2.5 rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    formFreq === 'once'
                      ? 'border-primary bg-primary/10 text-foreground'
                      : 'border-border bg-background hover:bg-accent',
                  )}
                >
                  <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    <span>
                      <span className="block text-sm font-semibold">单次任务</span>
                    <span className="mt-1 block text-xs leading-4 text-muted-foreground">在指定日期完成一次，完成后不再出现在后续待办中。</span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setFormFreq((current) => current === 'weekly' ? 'weekly' : 'daily')}
                  aria-pressed={formFreq === 'daily' || formFreq === 'weekly'}
                  className={cn(
                    'flex min-h-20 items-start gap-2.5 rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    formFreq === 'daily' || formFreq === 'weekly'
                      ? 'border-primary bg-primary/10 text-foreground'
                      : 'border-border bg-background hover:bg-accent',
                  )}
                >
                  <Repeat2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  <span>
                    <span className="block text-sm font-semibold">重复计划</span>
                    <span className="mt-1 block text-xs leading-4 text-muted-foreground">按每天或每周节奏，持续安排学习。</span>
                  </span>
                </button>
              </div>
              {formScheduleSelectionMissing && (
                <p id="plan-form-type-error" className="text-xs text-destructive" role="alert">
                  请先重新选择这项计划的安排方式
                </p>
              )}
            </section>

          <div className="space-y-2">
            <Label htmlFor="plan-form-title">计划名称</Label>
            <Input
              id="plan-form-title"
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              placeholder="例如：完成一套阅读练习"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="plan-form-description">计划内容</Label>
            <Textarea
              id="plan-form-description"
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
              placeholder="详细描述你的学习计划（可选）"
              rows={3}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="plan-form-category">分类</Label>
            <Select value={formCategory} onValueChange={(v) => v && setFormCategory(v)}>
              <SelectTrigger id="plan-form-category" className="w-full">
                <SelectValue>
                  {(value) => (value ? getWorkspaceSubjectLabel(workspaceConfig, String(value)) : '选择分类')}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {PLAN_CENTER_CREATION_CATEGORIES.map((category) => (
                  <SelectItem key={category} value={category}>{getWorkspaceSubjectLabel(workspaceConfig, category)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {workspaceConfig.enabledModules.words && (
              <p className="text-xs leading-5 text-muted-foreground">
                词汇计划使用专用模板，请在
                <button
                  type="button"
                  className="mx-1 rounded-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => {
                    onOpenChange(false)
                    onNavigateWords()
                  }}
                >
                  词汇中心
                </button>
                创建。
              </p>
            )}
          </div>

            {formFreq === 'once' && (
              <section className="space-y-3 rounded-xl border border-border bg-surface-subtle p-3" aria-labelledby="plan-form-once-schedule-label">
                <div>
                  <h3 id="plan-form-once-schedule-label" className="text-sm font-semibold">这一次安排</h3>
                  <p className="mt-1 text-xs leading-4 text-muted-foreground">任务只会在该日期出现在待办中。</p>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="min-w-0 space-y-2">
                    <Label htmlFor="plan-form-scheduled-date">执行日期</Label>
                    <Input
                      id="plan-form-scheduled-date"
                      type="date"
                      value={formScheduledDate}
                      onChange={(event) => setFormScheduledDate(event.target.value)}
                      aria-invalid={formScheduledDateMissing}
                      aria-describedby={formScheduledDateMissing ? 'plan-form-date-error' : undefined}
                    />
                  </div>
                  <div className="min-w-0 space-y-2">
                    <Label htmlFor="plan-form-time">开始时间（可选）</Label>
                    <Input
                      id="plan-form-time"
                      type="time"
                      value={formTime}
                      onChange={(event) => setFormTime(event.target.value)}
                    />
                  </div>
                </div>
                {formScheduledDateMissing && (
                  <p id="plan-form-date-error" className="text-xs text-destructive" role="alert">
                    单次任务需要选择有效的执行日期
                  </p>
                )}
              </section>
            )}

            {(formFreq === 'daily' || formFreq === 'weekly') && (
              <section className="space-y-3 rounded-xl border border-border bg-surface-subtle p-3" aria-labelledby="plan-form-recurring-schedule-label">
                <div>
                  <h3 id="plan-form-recurring-schedule-label" className="text-sm font-semibold">重复安排</h3>
                  <p className="mt-1 text-xs leading-4 text-muted-foreground">只保存一条计划规则，不会预先写入未来每一天的任务。</p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="plan-form-frequency">重复节奏</Label>
                  <Select value={formFreq} onValueChange={(value) => value && setFormFreq(value as 'daily' | 'weekly')}>
                    <SelectTrigger id="plan-form-frequency" className="w-full">
                      <SelectValue>{FREQUENCY_LABELS[formFreq]}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="daily">每天</SelectItem>
                      <SelectItem value="weekly">每周指定日期</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {formFreq === 'weekly' && (
                  <div className="space-y-2">
                    <span id="plan-form-weekdays-label" className="block text-sm font-medium">执行星期</span>
                    <div
                      className="flex flex-wrap gap-1.5"
                      role="group"
                      aria-labelledby="plan-form-weekdays-label"
                      aria-describedby={formWeekDaysMissing ? 'plan-form-weekdays-error' : undefined}
                      aria-invalid={formWeekDaysMissing}
                    >
                      {WEEKDAY_OPTIONS.map((day) => (
                        <button
                          key={day.value}
                          type="button"
                          onClick={() => toggleWeekDay(day.value)}
                          aria-pressed={formWeekDays.includes(day.value)}
                          aria-label={`星期${day.label}`}
                          className={cn(
                            'flex h-9 w-9 items-center justify-center rounded-lg text-sm font-medium transition-all',
                            formWeekDays.includes(day.value)
                              ? 'bg-primary text-primary-foreground'
                              : 'border bg-background hover:bg-accent',
                          )}
                        >
                          {day.label}
                        </button>
                      ))}
                    </div>
                    {formWeekDaysMissing && (
                      <p id="plan-form-weekdays-error" className="text-xs text-destructive" role="alert">
                        每周计划至少需要选择一天
                      </p>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="min-w-0 space-y-2">
                    <Label htmlFor="plan-form-start-date">开始日期</Label>
                    <Input
                      id="plan-form-start-date"
                      type="date"
                      value={formStartDate}
                      onChange={(event) => setFormStartDate(event.target.value)}
                      aria-invalid={formStartDateMissing || formDateRangeInvalid}
                      aria-describedby={formStartDateMissing || formDateRangeInvalid ? 'plan-form-range-error' : undefined}
                    />
                  </div>
                  <div className="min-w-0 space-y-2">
                    <Label htmlFor="plan-form-end-date">结束日期（可选）</Label>
                    <Input
                      id="plan-form-end-date"
                      type="date"
                      value={formEndDate}
                      min={formStartDate || undefined}
                      onChange={(event) => setFormEndDate(event.target.value)}
                      aria-invalid={formDateRangeInvalid}
                      aria-describedby={formDateRangeInvalid ? 'plan-form-range-error' : undefined}
                    />
                  </div>
                </div>
                {(formStartDateMissing || formDateRangeInvalid) && (
                  <p id="plan-form-range-error" className="text-xs text-destructive" role="alert">
                    {formStartDateMissing ? '重复计划需要选择开始日期' : '结束日期不能早于开始日期'}
                  </p>
                )}

                <div className="space-y-2">
                  <Label htmlFor="plan-form-time">开始时间（可选）</Label>
                  <Input
                    id="plan-form-time"
                    type="time"
                    value={formTime}
                    onChange={(event) => setFormTime(event.target.value)}
                  />
                </div>
              </section>
            )}

            {formFreq !== 'custom' && (
              <div className="space-y-2">
                <Label htmlFor="plan-form-duration">预计时长（可选）</Label>
                <div className="relative">
                  <Input
                    id="plan-form-duration"
                    type="number"
                    inputMode="numeric"
                    min="1"
                    max="1440"
                    value={formDuration}
                    onChange={(event) => setFormDuration(event.target.value)}
                    placeholder="例如：45"
                    className="pr-12"
                    aria-invalid={formDurationInvalid}
                    aria-describedby={formDurationInvalid ? 'plan-form-duration-error' : undefined}
                  />
                  <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">分钟</span>
                </div>
                {formDurationInvalid && (
                  <p id="plan-form-duration-error" className="text-xs text-destructive" role="alert">
                    请输入 1 到 1440 之间的整数分钟数
                  </p>
                )}
              </div>
            )}

            <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-surface-subtle px-3 py-2.5">
              <div>
                <Label htmlFor="plan-form-active" className="cursor-pointer">启用此计划</Label>
                <p className="mt-1 text-xs text-muted-foreground">
                  {formFreq === 'once' ? '暂停后不会在安排日期出现在待办中' : '暂停后不会继续出现在每日待办中'}
                </p>
              </div>
              <Switch
                id="plan-form-active"
                checked={formActive}
                onCheckedChange={setFormActive}
                aria-label="启用此计划"
              />
            </div>

            <ContentCloudLocationField
              entityKind="study_plan"
              entityId={editingId}
              value={formCloudMode}
              onValueChange={setFormCloudMode}
              disabled={formSaving}
              relatedContent={{
                entityKind: 'plan_execution',
                label: '执行记录',
                unit: '条',
                count: formPlanExecutionIds.length,
                entityIds: formPlanExecutionIds,
              }}
            />
          </div>
        </div>

        <DialogFooter className="shrink-0 flex-col gap-2 border-t border-border bg-background px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[0_-8px_18px_-18px_rgb(15_23_42_/_0.45)] sm:flex-row sm:justify-end md:px-6">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="w-full sm:w-auto">
            取消
          </Button>
          <Button
            type="button"
            onClick={() => void handleSave()}
            disabled={!formTitle.trim() || formHasSchedulingError || formSaving}
            aria-describedby={formErrorDescription}
            className="w-full sm:w-auto"
          >
            {formSaving ? '正在保存…' : editingId ? '保存' : '添加'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
