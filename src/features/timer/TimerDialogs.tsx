import { useEffect, useId, useRef, useState } from 'react'
import { format } from 'date-fns'
import type { TimerRecord, TimerSubject } from '@/lib/types'
import { useTimerStore } from '@/stores/timerStore'
import { resolveTimerRecordDuration } from '@/lib/timerRecordView'
import {
  setTrackerContentCloudLocation,
  trackerContentCloudMode,
  type TrackerContentCloudMode,
} from '@/sync/trackerContentCloudPolicy'
import { ContentCloudLocationField } from '@/components/sync/ContentCloudLocationField'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { formatDuration, SUBJECT_CONFIG } from './timerConstants'
import { useWorkspaceConfig } from '@/features/workspace/useWorkspaceConfig'

// ===== 练习记录表单弹窗（计时结束后 / 手动添加） =====
export function RecordFormDialog({
  open,
  onOpenChange,
  onSaved,
  defaultSubject,
  defaultDuration,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved?: () => void
  defaultSubject: TimerSubject
  defaultDuration: number // 实际时长（秒）
}) {
  const addRecord = useTimerStore((s) => s.addRecord)
  const workspaceConfig = useWorkspaceConfig()
  const fieldId = useId()
  const subjectLabelId = `${fieldId}-subject-label`
  const durationId = `${fieldId}-duration`
  const noteId = `${fieldId}-note`

  const [subject, setSubject] = useState<TimerSubject>(defaultSubject)
  const [durationMinutes, setDurationMinutes] = useState('')
  const [durationEdited, setDurationEdited] = useState(false)
  const [note, setNote] = useState('')
  const [cloudMode, setCloudMode] = useState<TrackerContentCloudMode>('local')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const submittingRef = useRef(false)

  // 弹窗打开时初始化表单
  useEffect(() => {
    if (open) {
      setSubject(defaultSubject)
      const mins = Math.max(1, Math.round(defaultDuration / 60))
      setDurationMinutes(String(mins))
      setDurationEdited(false)
      setNote('')
      setCloudMode('local')
    }
  }, [open, defaultSubject, defaultDuration])

  const handleSubmit = async () => {
    if (submittingRef.current) return
    const resolvedDuration = resolveTimerRecordDuration(
      defaultDuration,
      durationMinutes,
      durationEdited,
    )
    if (resolvedDuration === undefined) return

    submittingRef.current = true
    setIsSubmitting(true)
    try {
      const result = await addRecord({
        subject,
        date: format(new Date(), 'yyyy-MM-dd'),
        duration: resolvedDuration,
        note: note.trim() || undefined,
      })

      if (result.status !== 'applied') {
        window.alert(result.error?.message ?? '练习记录暂时无法保存，请稍后重试。')
        return
      }

      if (result.targetId) {
        setTrackerContentCloudLocation({
          entityKind: 'timer_record',
          entityId: result.targetId,
          mode: cloudMode,
        })
      }

      onSaved?.()
      onOpenChange(false)
    } finally {
      submittingRef.current = false
      setIsSubmitting(false)
    }
  }

  const canSubmit = resolveTimerRecordDuration(
    defaultDuration,
    durationMinutes,
    durationEdited,
  ) !== undefined

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && submittingRef.current) return
        onOpenChange(nextOpen)
      }}
    >
      <DialogContent
        aria-busy={isSubmitting}
        className="max-h-[90dvh] max-w-[calc(100vw-2rem)] overflow-y-auto sm:max-h-[88dvh] sm:max-w-xl"
      >
        <DialogHeader>
          <DialogTitle>记录练习</DialogTitle>
          <DialogDescription>记录本次练习的科目、时长和心得。</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          {/* 科目选择 */}
          <div className="flex flex-col gap-1.5">
            <Label id={subjectLabelId}>科目</Label>
            <div className="flex flex-wrap items-center gap-2" role="group" aria-labelledby={subjectLabelId}>
              {(Object.keys(SUBJECT_CONFIG) as TimerSubject[]).map((key) => {
                const config = SUBJECT_CONFIG[key]
                const isActive = subject === key
                return (
                  <Button
                    key={key}
                    variant={isActive ? 'default' : 'outline'}
                    size="sm"
                    type="button"
                    onClick={() => setSubject(key)}
                    aria-pressed={isActive}
                    aria-label={`选择${workspaceConfig.subjectLabels[key]}科目`}
                    className="text-sm gap-1.5"
                  >
                    {config.icon}
                    {workspaceConfig.subjectLabels[key]}
                  </Button>
                )
              })}
            </div>
          </div>

          {/* 实际时长 */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={durationId}>实际时长（分钟）</Label>
            <Input
              id={durationId}
              type="number"
              min={1}
              placeholder="例如：25"
              value={durationMinutes}
              onChange={(e) => {
                setDurationMinutes(e.target.value)
                setDurationEdited(true)
              }}
            />
            {!durationEdited && defaultDuration % 60 !== 0 && (
              <p className="text-xs text-muted-foreground">
                实际计时为 {formatDuration(defaultDuration)}；不修改分钟数将保留精确秒数。
              </p>
            )}
          </div>

          {/* 内容/心得 */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={noteId}>内容 / 心得</Label>
            <Textarea
              id={noteId}
              placeholder="记录练习内容、遇到的难点、收获等..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
            />
          </div>

          <ContentCloudLocationField
            entityKind="timer_record"
            value={cloudMode}
            onValueChange={setCloudMode}
            disabled={isSubmitting}
          />
        </div>

        <DialogFooter className="flex-col sm:flex-row gap-2">
          <DialogClose render={<Button type="button" variant="outline" disabled={isSubmitting} className="w-full sm:w-auto" />}>
            取消
          </DialogClose>
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={!canSubmit || isSubmitting}
            aria-busy={isSubmitting}
            className="w-full sm:w-auto"
          >
            {isSubmitting ? '保存中…' : '保存记录'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ===== 编辑记录弹窗 =====
export function EditRecordDialog({
  open,
  onOpenChange,
  record,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  record: TimerRecord | null
}) {
  const updateRecord = useTimerStore((s) => s.updateRecord)
  const workspaceConfig = useWorkspaceConfig()
  const fieldId = useId()
  const subjectLabelId = `${fieldId}-subject-label`
  const dateId = `${fieldId}-date`
  const durationId = `${fieldId}-duration`
  const noteId = `${fieldId}-note`

  const [subject, setSubject] = useState<TimerSubject>('general')
  const [durationMinutes, setDurationMinutes] = useState('')
  const [durationEdited, setDurationEdited] = useState(false)
  const [note, setNote] = useState('')
  const [cloudMode, setCloudMode] = useState<TrackerContentCloudMode>('local')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const submittingRef = useRef(false)

  // 弹窗打开时初始化
  useEffect(() => {
    if (open && record) {
      setSubject(record.subject)
      setDurationMinutes(String(Math.max(1, Math.round(record.duration / 60))))
      setDurationEdited(false)
      setNote(record.note ?? '')
      setCloudMode(trackerContentCloudMode({ entityKind: 'timer_record', entityId: record.id }))
    }
  }, [open, record])

  const handleSubmit = async () => {
    if (submittingRef.current || !record) return
    const resolvedDuration = resolveTimerRecordDuration(
      record.duration,
      durationMinutes,
      durationEdited,
    )
    if (resolvedDuration === undefined) return

    submittingRef.current = true
    setIsSubmitting(true)
    try {
      const result = await updateRecord(record.id, {
        subject,
        duration: resolvedDuration,
        note: note.trim() || undefined,
      })

      if (result.status !== 'applied') {
        window.alert(result.error?.message ?? '练习记录暂时无法保存，请稍后重试。')
        return
      }

      const targetId = result.targetId ?? record.id
      setTrackerContentCloudLocation({
        entityKind: 'timer_record',
        entityId: targetId,
        mode: cloudMode,
      })

      onOpenChange(false)
    } finally {
      submittingRef.current = false
      setIsSubmitting(false)
    }
  }

  const canSubmit = record !== null && resolveTimerRecordDuration(
    record.duration,
    durationMinutes,
    durationEdited,
  ) !== undefined

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && submittingRef.current) return
        onOpenChange(nextOpen)
      }}
    >
      <DialogContent
        aria-busy={isSubmitting}
        className="max-h-[90dvh] max-w-[calc(100vw-2rem)] overflow-y-auto sm:max-h-[88dvh] sm:max-w-xl"
      >
        <DialogHeader>
          <DialogTitle>编辑记录</DialogTitle>
          <DialogDescription>修改这条练习记录的信息。</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          {/* 科目选择 */}
          <div className="flex flex-col gap-1.5">
            <Label id={subjectLabelId}>科目</Label>
            <div className="flex flex-wrap items-center gap-2" role="group" aria-labelledby={subjectLabelId}>
              {(Object.keys(SUBJECT_CONFIG) as TimerSubject[]).map((key) => {
                const config = SUBJECT_CONFIG[key]
                const isActive = subject === key
                return (
                  <Button
                    key={key}
                    variant={isActive ? 'default' : 'outline'}
                    size="sm"
                    type="button"
                    onClick={() => setSubject(key)}
                    aria-pressed={isActive}
                    aria-label={`选择${workspaceConfig.subjectLabels[key]}科目`}
                    className="text-sm gap-1.5"
                  >
                    {config.icon}
                    {workspaceConfig.subjectLabels[key]}
                  </Button>
                )
              })}
            </div>
          </div>

          {/* 日期（只读展示） */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={dateId}>日期</Label>
            <Input id={dateId} value={record?.date ?? ''} readOnly />
          </div>

          {/* 时长 */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={durationId}>时长（分钟）</Label>
            <Input
              id={durationId}
              type="number"
              min={1}
              placeholder="例如：25"
              value={durationMinutes}
              onChange={(e) => {
                setDurationMinutes(e.target.value)
                setDurationEdited(true)
              }}
            />
            {!durationEdited && record && record.duration % 60 !== 0 && (
              <p className="text-xs text-muted-foreground">
                原始时长为 {formatDuration(record.duration)}；不修改分钟数将保留精确秒数。
              </p>
            )}
          </div>

          {/* 内容/心得 */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={noteId}>内容 / 心得</Label>
            <Textarea
              id={noteId}
              placeholder="记录练习内容、遇到的难点、收获等..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
            />
          </div>

          <ContentCloudLocationField
            entityKind="timer_record"
            entityId={record?.id}
            value={cloudMode}
            onValueChange={setCloudMode}
            disabled={isSubmitting}
          />
        </div>

        <DialogFooter className="flex-col sm:flex-row gap-2">
          <DialogClose render={<Button type="button" variant="outline" disabled={isSubmitting} className="w-full sm:w-auto" />}>
            取消
          </DialogClose>
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={!canSubmit || isSubmitting}
            aria-busy={isSubmitting}
            className="w-full sm:w-auto"
          >
            {isSubmitting ? '保存中…' : '保存修改'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ===== 删除确认弹窗 =====
export function DeleteConfirmDialog({
  open,
  onOpenChange,
  onConfirm,
  recordTitle,
  pending,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void | Promise<void>
  recordTitle: string
  pending: boolean
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!pending) onOpenChange(nextOpen)
      }}
    >
      <DialogContent aria-busy={pending} className="max-w-[calc(100vw-2rem)] sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>确认删除</DialogTitle>
          <DialogDescription>
            确定要删除「{recordTitle}」这条练习记录吗？此操作不可撤销。
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex-col sm:flex-row gap-2">
          <DialogClose render={<Button type="button" variant="outline" disabled={pending} className="w-full sm:w-auto" />}>
            取消
          </DialogClose>
          <Button
            type="button"
            variant="destructive"
            onClick={onConfirm}
            disabled={pending}
            aria-busy={pending}
            className="w-full sm:w-auto"
          >
            {pending ? '删除中…' : '删除'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
