import { useEffect, useMemo, useRef, useState } from 'react'
import { format } from 'date-fns'
import {
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  PenLine,
  RotateCcw,
  Search,
  Sparkles,
  TrashIcon,
} from 'lucide-react'
import type { PracticeRecord, PracticeType } from '@/lib/types'
import { usePracticeStore } from '@/stores/practiceStore'
import { useAiArtifactStore } from '@/stores/aiArtifactStore'
import { useWritingReportStore } from '@/stores/writingReportStore'
import {
  listAiArtifactsForAccess,
  type WritingFeedbackArtifactV2,
} from '@/ai/artifactRepository'
import { useAiArtifactAccess } from '@/ai/useAiArtifactAccess'
import {
  learnerAiTaskCoordinator,
  learnerAiTaskKey,
  learnerAiTaskScopeKey,
  useLearnerAiTaskState,
} from '@/ai/learnerAiTaskCoordinator'
import { DEFAULT_DATA_PAGE_SIZE, getDataPageCount, paginateItems } from '@/lib/dataView'
import {
  filterAndSortPracticeRecords,
  type PracticeRecordSortOrder,
} from '@/lib/practiceRecordView'
import { WritingCorrection, type WritingWorkspaceState } from '@/components/ai/WritingCorrection'
import { WritingFeedbackContent } from '@/components/ai/StructuredAIContent'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { DataPagination } from '@/components/ui/data-pagination'
import { DataToolbar } from '@/components/ui/data-toolbar'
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
import { DeleteConfirmDialog, PracticeFormDialog } from './PracticeDialogs'
import { PracticeRecordList, StatsSummary } from './PracticeRecordList'
import { WritingReportItem } from './WritingReportItem'
import {
  downloadWritingReport,
  SORT_LABELS,
  TYPE_LABEL_MAP,
} from './practiceHelpers'

// ===== Tab 内容 =====
export function TabPanel({ type, onAdd }: { type: PracticeType; onAdd: () => void }) {
  const allRecords = usePracticeStore((s) => s.records)
  const [editingRecord, setEditingRecord] = useState<PracticeRecord | null>(null)
  const [editDialogOpen, setEditDialogOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<PracticeRecord | null>(null)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const deletingRef = useRef(false)
  const [aiOpen, setAiOpen] = useState(false)
  const [writingCloseConfirmOpen, setWritingCloseConfirmOpen] = useState(false)
  const [writingWorkspaceState, setWritingWorkspaceState] = useState<WritingWorkspaceState>({
    generating: false,
    hasUnsavedResult: false,
  })
  const [reportsExpanded, setReportsExpanded] = useState(true)
  const [selectedWritingReportId, setSelectedWritingReportId] = useState<string | null>(null)
  const [pendingWritingDeleteId, setPendingWritingDeleteId] = useState<string | null>(null)
  const [writingDeleteError, setWritingDeleteError] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [sortOrder, setSortOrder] = useState<PracticeRecordSortOrder>('newest')
  const [currentPage, setCurrentPage] = useState(1)

  const deleteRecord = usePracticeStore((s) => s.deleteRecord)
  const writingReports = useWritingReportStore((s) => s.reports)
  const deleteWritingReport = useWritingReportStore((s) => s.deleteReport)
  const artifactAccess = useAiArtifactAccess()
  const scopeKey = learnerAiTaskScopeKey(artifactAccess)
  const writingTaskKey = scopeKey
    ? learnerAiTaskKey('writing_feedback', scopeKey, 'practice-writing')
    : null
  const { openRequestedTaskKey } = useLearnerAiTaskState()
  const aiArtifacts = useAiArtifactStore((state) => state.artifacts)
  const deleteAiArtifact = useAiArtifactStore((state) => state.deleteArtifact)
  const writingArtifacts = useMemo(
    () => listAiArtifactsForAccess(aiArtifacts, artifactAccess, 'writing_feedback')
      .filter((artifact): artifact is WritingFeedbackArtifactV2 => artifact.outputSchemaVersion === 2),
    [aiArtifacts, artifactAccess],
  )
  const selectedWritingReport = selectedWritingReportId
    ? writingArtifacts.find((artifact) => artifact.recordId === selectedWritingReportId) ?? null
    : null
  const pendingWritingDelete = pendingWritingDeleteId
    ? writingArtifacts.find((artifact) => artifact.recordId === pendingWritingDeleteId) ?? null
    : null

  const subjectRecordCount = useMemo(
    () => allRecords.filter((record) => record.type === type).length,
    [allRecords, type],
  )
  const filteredRecords = useMemo(
    () => filterAndSortPracticeRecords(allRecords, {
      type,
      searchQuery,
      dateFrom,
      dateTo,
      sortOrder,
    }),
    [allRecords, type, searchQuery, dateFrom, dateTo, sortOrder],
  )
  const totalPages = getDataPageCount(filteredRecords.length)
  const resolvedPage = Math.min(currentPage, totalPages)
  const paginatedRecords = useMemo(
    () => paginateItems(filteredRecords, resolvedPage),
    [filteredRecords, resolvedPage],
  )
  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    Boolean(dateFrom) ||
    Boolean(dateTo) ||
    sortOrder !== 'newest'
  const dateRangeInvalid = Boolean(dateFrom && dateTo && dateFrom > dateTo)

  useEffect(() => {
    setCurrentPage(1)
  }, [searchQuery, dateFrom, dateTo, sortOrder])

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages)
  }, [currentPage, totalPages])

  useEffect(() => {
    if (selectedWritingReportId && !selectedWritingReport) setSelectedWritingReportId(null)
    if (pendingWritingDeleteId && !pendingWritingDelete) {
      setPendingWritingDeleteId(null)
      setWritingDeleteError('')
    }
  }, [pendingWritingDelete, pendingWritingDeleteId, selectedWritingReport, selectedWritingReportId])

  useEffect(() => {
    if (type !== 'writing' || !writingTaskKey || openRequestedTaskKey !== writingTaskKey) return
    setAiOpen(true)
    learnerAiTaskCoordinator.consumeOpenRequest(writingTaskKey)
  }, [openRequestedTaskKey, type, writingTaskKey])

  const clearFilters = () => {
    setSearchQuery('')
    setDateFrom('')
    setDateTo('')
    setSortOrder('newest')
    setCurrentPage(1)
  }

  const handleEdit = (record: PracticeRecord) => {
    setEditingRecord(record)
    setEditDialogOpen(true)
  }

  const handleDeleteClick = (record: PracticeRecord) => {
    setDeleteTarget(record)
    setDeleteDialogOpen(true)
  }

  const handleDeleteConfirm = async () => {
    if (deletingRef.current || !deleteTarget) return
    deletingRef.current = true
    setIsDeleting(true)
    try {
      const result = await deleteRecord(deleteTarget.id)
      if (result.status !== 'applied' && result.status !== 'not_found') {
        window.alert(result.error?.message ?? '模考记录暂时无法删除，请稍后重试。')
        return
      }
      setDeleteDialogOpen(false)
      setDeleteTarget(null)
    } finally {
      deletingRef.current = false
      setIsDeleting(false)
    }
  }

  return (
    <div className="space-y-4 md:space-y-5">
      <StatsSummary type={type} />

      {/* 写作 Tab AI 批改入口 */}
      {type === 'writing' && (
        <Card interactive className="py-0">
          <button
            type="button"
            onClick={() => setAiOpen(true)}
            aria-label="打开 AI 写作批改"
            className="flex min-h-[64px] w-full items-center justify-between gap-3 px-3 text-left md:px-4"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-subject-writing-soft text-subject-writing">
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-sm font-semibold">AI 写作批改</p>
                <p className="mt-0.5 text-sm text-muted-foreground">提供题目信息与作文，生成可执行反馈</p>
              </div>
            </div>
            <span className="shrink-0 text-sm font-medium text-primary">开始批改 →</span>
          </button>
        </Card>
      )}

      <DataToolbar
        aria-label={`筛选${TYPE_LABEL_MAP[type]}模考记录`}
        mobileFilterTitle={`筛选${TYPE_LABEL_MAP[type]}模考记录`}
        mobileFilterCount={
          Number(sortOrder !== 'newest')
          + Number(Boolean(dateFrom))
          + Number(Boolean(dateTo))
        }
        search={(
          <div className="space-y-1.5">
            <Label htmlFor={`practice-${type}-search`} className="text-xs text-muted-foreground">搜索</Label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                id={`practice-${type}-search`}
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="搜索主题、备注或日期"
                className="pl-8"
              />
            </div>
          </div>
        )}
        filters={(
          <div className="w-full space-y-1.5 sm:max-w-xs">
            <Label htmlFor={`practice-${type}-sort`} className="text-xs text-muted-foreground">排序</Label>
            <Select value={sortOrder} onValueChange={(value) => value && setSortOrder(value as PracticeRecordSortOrder)}>
              <SelectTrigger id={`practice-${type}-sort`} className="w-full">
                <SelectValue>{SORT_LABELS[sortOrder]}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {(Object.entries(SORT_LABELS) as Array<[PracticeRecordSortOrder, string]>).map(([value, label]) => (
                  <SelectItem key={value} value={value}>{label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        actions={(
          <Button
            type="button"
            variant="outline"
            onClick={clearFilters}
            disabled={!hasActiveFilters}
            className="w-full sm:w-auto"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            清空筛选
          </Button>
        )}
        summary={(
          <span>
            找到 <strong className="font-semibold tabular-nums text-foreground">{filteredRecords.length}</strong> 条记录，每页最多 {DEFAULT_DATA_PAGE_SIZE} 条
          </span>
        )}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor={`practice-${type}-date-from`} className="text-xs text-muted-foreground">开始日期</Label>
            <Input
              id={`practice-${type}-date-from`}
              type="date"
              value={dateFrom}
              max={dateTo || undefined}
              aria-invalid={dateRangeInvalid}
              onChange={(event) => setDateFrom(event.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`practice-${type}-date-to`} className="text-xs text-muted-foreground">结束日期</Label>
            <Input
              id={`practice-${type}-date-to`}
              type="date"
              value={dateTo}
              min={dateFrom || undefined}
              aria-invalid={dateRangeInvalid}
              onChange={(event) => setDateTo(event.target.value)}
            />
          </div>
        </div>
        {dateRangeInvalid && (
          <p className="mt-2 text-xs text-destructive" role="alert">开始日期不能晚于结束日期</p>
        )}
      </DataToolbar>

      <PracticeRecordList
        records={paginatedRecords}
        type={type}
        hasAnyRecords={subjectRecordCount > 0}
        hasActiveFilters={hasActiveFilters}
        onAdd={onAdd}
        onClearFilters={clearFilters}
        onEdit={handleEdit}
        onDelete={handleDeleteClick}
      />

      <DataPagination
        currentPage={resolvedPage}
        totalPages={totalPages}
        totalItems={filteredRecords.length}
        onPageChange={setCurrentPage}
        itemLabel="条记录"
        aria-label={`${TYPE_LABEL_MAP[type]}模考记录分页`}
      />

      {/* 编辑弹窗 */}
      <PracticeFormDialog
        open={editDialogOpen}
        onOpenChange={(open) => {
          setEditDialogOpen(open)
          if (!open) setEditingRecord(null)
        }}
        editRecord={editingRecord}
        defaultType={type}
      />

      {/* 删除确认弹窗 */}
      <DeleteConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        onConfirm={handleDeleteConfirm}
        recordTitle={deleteTarget?.topic || deleteTarget?.date || '该条记录'}
        pending={isDeleting}
      />

      {/* AI 写作批改弹窗 */}
      {type === 'writing' && (
        <Dialog
          open={aiOpen}
          onOpenChange={(open) => {
            if (open) {
              setAiOpen(true)
              return
            }
            if (writingWorkspaceState.hasUnsavedResult) {
              setWritingCloseConfirmOpen(true)
              return
            }
            setAiOpen(false)
            setWritingWorkspaceState({ generating: false, hasUnsavedResult: false })
          }}
        >
          <DialogContent className="!inset-0 !top-0 !left-0 !h-dvh !max-h-none !max-w-none !translate-x-0 !translate-y-0 !rounded-none grid-rows-[auto_minmax(0,1fr)] gap-0 p-0 sm:!top-1/2 sm:!left-1/2 sm:!h-[min(94dvh,60rem)] sm:!max-h-[94dvh] sm:!w-[min(94vw,72rem)] sm:!max-w-none sm:!-translate-x-1/2 sm:!-translate-y-1/2 sm:!rounded-xl">
            <DialogHeader className="shrink-0 border-b bg-background/95 px-4 pb-3.5 pt-4 backdrop-blur sm:px-6 sm:pt-5">
              <DialogTitle className="flex items-center gap-2 pr-10 text-lg">
                <Sparkles className="h-5 w-5 text-amber-500" />
                IELTS 写作反馈
              </DialogTitle>
              <DialogDescription className="pr-8 text-sm leading-6">提供题目信息与作文；深度分析会逐项核对具体题目要求。</DialogDescription>
            </DialogHeader>
            <div className="min-h-0 overflow-y-auto overscroll-contain px-4 pb-0 pt-4 sm:px-6 sm:pt-5">
              <WritingCorrection
                onWorkspaceStateChange={setWritingWorkspaceState}
                quotaActive={aiOpen}
              />
            </div>
          </DialogContent>
        </Dialog>
      )}

      <Dialog open={writingCloseConfirmOpen} onOpenChange={setWritingCloseConfirmOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>放弃未保存的写作报告？</DialogTitle>
            <DialogDescription>
              这份 AI 反馈还没有保存。关闭后反馈会丢失，但题目和作文草稿仍会保留。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setWritingCloseConfirmOpen(false)}>继续查看</Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                setWritingCloseConfirmOpen(false)
                if (writingTaskKey) learnerAiTaskCoordinator.clearTerminalTask(writingTaskKey)
                setAiOpen(false)
                setWritingWorkspaceState({ generating: false, hasUnsavedResult: false })
              }}
            >
              放弃并关闭
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* AI 写作报告：V2 使用账号隔离的统一内容仓库；旧报告只读保留。 */}
      {type === 'writing' && (writingArtifacts.length > 0 || writingReports.length > 0) && (
        <Card size="sm" className="mt-3">
          <CardContent>
            <button
              type="button"
              onClick={() => setReportsExpanded(!reportsExpanded)}
              aria-expanded={reportsExpanded}
              aria-controls="writing-report-list"
              className="w-full flex items-center justify-between"
            >
              <div className="flex items-center gap-2">
                <PenLine className="h-4 w-4 text-amber-500" />
                <h4 className="font-semibold text-sm">写作反馈报告 ({writingArtifacts.length + writingReports.length})</h4>
              </div>
              {reportsExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
            {reportsExpanded && (
              <div id="writing-report-list" className="mt-2 space-y-2">
                {writingArtifacts.map((report) => (
                  <div key={report.recordId} className="flex items-center gap-2 rounded-lg border border-border/70 px-2.5 py-2">
                    <button
                      type="button"
                      onClick={() => setSelectedWritingReportId(report.recordId)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-subject-writing-soft text-subject-writing">
                        <FileText className="size-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{report.title}</span>
                        <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                          英文 {report.content.submission.wordCount} 词 · {report.source === 'managed' ? 'Lexi AI' : '历史外部来源'} · {format(new Date(report.createdAt), 'yyyy-MM-dd HH:mm')}
                        </span>
                      </span>
                    </button>
                    <Button type="button" variant="ghost" size="icon-sm" className="size-10 sm:size-8" onClick={() => downloadWritingReport(report)} aria-label={`导出${report.title}`}>
                      <Download className="size-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="size-10 text-destructive hover:text-destructive sm:size-8"
                      onClick={() => {
                        setWritingDeleteError('')
                        setPendingWritingDeleteId(report.recordId)
                      }}
                      aria-label={`删除${report.title}`}
                    >
                      <TrashIcon className="size-3.5" />
                    </Button>
                  </div>
                ))}

                {writingReports.length > 0 && (
                  <details className="rounded-lg border border-dashed border-border/70 px-2.5 py-2">
                    <summary className="cursor-pointer text-xs font-medium text-muted-foreground">
                      旧版报告（{writingReports.length}）· 缺少题目与评分依据
                    </summary>
                    <div className="mt-2 space-y-2">
                      {writingReports.map((report) => (
                        <WritingReportItem
                          key={report.id}
                          report={report}
                          onDelete={() => deleteWritingReport(report.id)}
                        />
                      ))}
                    </div>
                  </details>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Dialog open={selectedWritingReport !== null} onOpenChange={(open) => { if (!open) setSelectedWritingReportId(null) }}>
        <DialogContent className="!inset-0 !top-0 !left-0 !h-dvh !max-h-none !max-w-none !translate-x-0 !translate-y-0 !rounded-none grid-rows-[auto_minmax(0,1fr)_auto] gap-0 p-0 sm:!top-1/2 sm:!left-1/2 sm:!h-[min(94dvh,60rem)] sm:!max-h-[94dvh] sm:!w-[min(94vw,72rem)] sm:!max-w-none sm:!-translate-x-1/2 sm:!-translate-y-1/2 sm:!rounded-xl">
          {selectedWritingReport && (
            <>
              <DialogHeader className="shrink-0 border-b bg-background/95 px-4 pb-3 pt-4 backdrop-blur sm:px-6 sm:pt-5">
                <DialogTitle className="pr-8">{selectedWritingReport.title}</DialogTitle>
                <DialogDescription>
                  英文 {selectedWritingReport.content.submission.wordCount} 词 · {selectedWritingReport.source === 'managed' ? 'Lexi AI' : '历史外部来源'} · {format(new Date(selectedWritingReport.createdAt), 'yyyy-MM-dd HH:mm')}
                </DialogDescription>
              </DialogHeader>
              <div className="min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
                <WritingFeedbackContent
                  submission={selectedWritingReport.content.submission}
                  feedback={selectedWritingReport.content.feedback}
                  overallBand={selectedWritingReport.content.overallBand}
                />
                <details className="mt-5 rounded-lg border border-border/70 px-3 py-2">
                  <summary className="cursor-pointer text-sm font-medium">查看原始作文</summary>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{selectedWritingReport.content.submission.essayText}</p>
                </details>
              </div>
              <DialogFooter className="mx-0 mb-0 shrink-0 px-4 py-3 sm:px-6">
                <Button type="button" variant="outline" onClick={() => downloadWritingReport(selectedWritingReport)}>
                  <Download className="size-4" aria-hidden="true" />导出 Markdown
                </Button>
                <Button type="button" onClick={() => setSelectedWritingReportId(null)}>关闭</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={pendingWritingDelete !== null} onOpenChange={(open) => {
        if (!open) {
          setPendingWritingDeleteId(null)
          setWritingDeleteError('')
        }
      }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>删除这份写作报告？</DialogTitle>
            <DialogDescription>删除不会影响作文练习记录，且无法撤销。</DialogDescription>
          </DialogHeader>
          {writingDeleteError && <p className="text-sm text-destructive" role="alert">{writingDeleteError}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPendingWritingDeleteId(null)}>取消</Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                if (!pendingWritingDelete) return
                try {
                  const deleted = deleteAiArtifact(pendingWritingDelete.recordId, artifactAccess)
                  if (!deleted) {
                    setWritingDeleteError('账号状态已变化，这份报告没有被删除。')
                    return
                  }
                  if (selectedWritingReportId === pendingWritingDelete.recordId) setSelectedWritingReportId(null)
                  setPendingWritingDeleteId(null)
                  setWritingDeleteError('')
                } catch {
                  setWritingDeleteError('删除结果无法写入当前设备，报告保持不变。')
                }
              }}
            >
              删除报告
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
