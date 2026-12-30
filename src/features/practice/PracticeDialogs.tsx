import { useEffect, useRef, useState } from 'react'
import { format } from 'date-fns'
import type { PracticeRecord, PracticeType } from '@/lib/types'
import { PRACTICE_TYPE_OPTIONS } from '@/lib/constants'
import { usePracticeStore } from '@/stores/practiceStore'
import { useWorkspaceConfig } from '@/features/workspace/useWorkspaceConfig'
import {
  decodeScoreFromStorage,
  encodeScoreForStorage,
  getScoreScaleMeta,
} from '@/features/workspace/workspaceConfig'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { IeltsScoreSlider } from './IeltsScoreSlider'
import { TYPE_COLOR_MAP } from './practiceHelpers'

// ===== 表单弹窗 =====
export function PracticeFormDialog({
  open,
  onOpenChange,
  editRecord,
  defaultType,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  editRecord: PracticeRecord | null
  defaultType: PracticeType
}) {
  const addRecord = usePracticeStore((s) => s.addRecord)
  const updateRecord = usePracticeStore((s) => s.updateRecord)
  const workspaceConfig = useWorkspaceConfig()

  const isEdit = editRecord !== null

  const [type, setType] = useState<PracticeType>(defaultType)
  const activeScale = workspaceConfig.subjectScoreScales[type]
  const activeScaleMeta = getScoreScaleMeta(activeScale)
  const [date, setDate] = useState('')
  const [topic, setTopic] = useState('')
  const [duration, setDuration] = useState('')
  const [score, setScore] = useState<number>(0)
  const [note, setNote] = useState('')
  const [cloudMode, setCloudMode] = useState<TrackerContentCloudMode>('local')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const submittingRef = useRef(false)
  const formId = `practice-${isEdit ? `edit-${editRecord?.id ?? defaultType}` : `add-${defaultType}`}`

  // 当弹窗打开或 editRecord 变化时，初始化表单内容
  useEffect(() => {
    if (open) {
      if (isEdit && editRecord) {
        const editScale = workspaceConfig.subjectScoreScales[editRecord.type]
        setType(editRecord.type)
        setDate(editRecord.date)
        setTopic(editRecord.topic ?? '')
        setDuration(String(editRecord.duration))
        setScore(decodeScoreFromStorage(editRecord.score, editScale) ?? 0)
        setNote(editRecord.note ?? '')
        setCloudMode(trackerContentCloudMode({ entityKind: 'practice_record', entityId: editRecord.id }))
      } else {
        setType(defaultType)
        setDate(format(new Date(), 'yyyy-MM-dd'))
        setTopic('')
        setDuration('')
        setScore(0)
        setNote('')
        setCloudMode('local')
      }
    }
  }, [open, isEdit, editRecord, defaultType, workspaceConfig.subjectScoreScales])

  const handleSubmit = async () => {
    if (submittingRef.current) return
    const durationNum = parseInt(duration, 10)
    if (!date || !durationNum || durationNum <= 0) return

    const data = {
      type,
      date,
      topic: topic.trim() || undefined,
      duration: durationNum,
      score: encodeScoreForStorage(score, activeScale),
      note: note.trim() || undefined,
    }

    submittingRef.current = true
    setIsSubmitting(true)
    try {
      const result = isEdit && editRecord
        ? await updateRecord(editRecord.id, data)
        : await addRecord(data)

      if (result.status !== 'applied') {
        window.alert(result.error?.message ?? '模考记录暂时无法保存，请稍后重试。')
        return
      }

      const targetId = result.targetId ?? editRecord?.id
      if (targetId) {
        setTrackerContentCloudLocation({
          entityKind: 'practice_record',
          entityId: targetId,
          mode: cloudMode,
        })
      }

      onOpenChange(false)
    } finally {
      submittingRef.current = false
      setIsSubmitting(false)
    }
  }

  const canSubmit = date && parseInt(duration, 10) > 0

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
          <DialogTitle>{isEdit ? '编辑模考' : '添加模考'}</DialogTitle>
          <DialogDescription>
            {isEdit ? '修改这条模考记录的信息。' : '记录一次模考练习。'}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          {/* 科目选择（添加模式下可选） */}
          <div className="flex flex-col gap-1.5">
            <Label
              id={`${formId}-subject-label`}
              htmlFor={`${formId}-subject`}
            >
              科目
            </Label>
            {isEdit ? (
              <div
                id={`${formId}-subject`}
                role="textbox"
                aria-readonly="true"
                aria-labelledby={`${formId}-subject-label`}
                className="h-8 px-2.5 flex items-center rounded-lg border border-input text-sm font-medium"
                style={{ color: TYPE_COLOR_MAP[type] }}
              >
                {workspaceConfig.subjectLabels[type]}
              </div>
            ) : (
              <Select
                value={type}
                onValueChange={(v) => {
                  const nextType = v as PracticeType
                  setType(nextType)
                  setScore(0)
                }}
              >
                <SelectTrigger id={`${formId}-subject`} className="w-full">
                  <SelectValue>
                    {(value) => (value ? workspaceConfig.subjectLabels[value as PracticeType] : '选择科目')}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {PRACTICE_TYPE_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      <span style={{ color: opt.color }}>{workspaceConfig.subjectLabels[opt.value]}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          {/* 日期 */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${formId}-date`}>日期</Label>
            <Input
              id={`${formId}-date`}
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>

          {/* 主题 */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${formId}-topic`}>主题</Label>
            <Input
              id={`${formId}-topic`}
              placeholder="例如：剑桥真题15 Test3"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
            />
          </div>

          {/* 时长 */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${formId}-duration`}>时长（分钟）</Label>
            <Input
              id={`${formId}-duration`}
              type="number"
              min={1}
              placeholder="例如：60"
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
            />
          </div>

          {/* 评分：按当前科目的评分制动态渲染 */}
          {activeScale !== 'none' && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${formId}-score`}>
                {activeScale === 'band9' ? '雅思分数' : `分数（满分 ${activeScaleMeta.max} 分，可选）`}
              </Label>
              {activeScale === 'band9' ? (
                <IeltsScoreSlider id={`${formId}-score`} value={score} onChange={setScore} />
              ) : (
                <Input
                  id={`${formId}-score`}
                  type="number"
                  min={0}
                  max={activeScaleMeta.max}
                  step={0.5}
                  placeholder={`0 – ${activeScaleMeta.max}（留空为未评分）`}
                  value={score > 0 ? score : ''}
                  onChange={(e) => {
                    const parsed = Number.parseFloat(e.target.value)
                    setScore(Number.isFinite(parsed) && parsed > 0 ? Math.min(activeScaleMeta.max, parsed) : 0)
                  }}
                />
              )}
            </div>
          )}

          {/* 备注 */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${formId}-note`}>备注</Label>
            <Textarea
              id={`${formId}-note`}
              placeholder="练习心得、薄弱环节等..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
            />
          </div>

          <ContentCloudLocationField
            entityKind="practice_record"
            entityId={editRecord?.id}
            value={cloudMode}
            onValueChange={setCloudMode}
            disabled={isSubmitting}
          />
        </div>

        <DialogFooter className="flex-col sm:flex-row gap-2">
          <DialogClose render={<Button variant="outline" disabled={isSubmitting} className="w-full sm:w-auto" />}>
            取消
          </DialogClose>
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={!canSubmit || isSubmitting}
            aria-busy={isSubmitting}
            className="w-full sm:w-auto"
          >
            {isSubmitting ? '保存中…' : isEdit ? '保存修改' : '添加'}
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
          <DialogClose render={<Button variant="outline" disabled={pending} className="w-full sm:w-auto" />}>
            取消
          </DialogClose>
          <Button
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
