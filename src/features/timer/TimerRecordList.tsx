import { useEffect, useMemo, useRef, useState } from 'react'
import { Pencil, Plus, RotateCcw, Search, Trash2 } from 'lucide-react'
import type { TimerRecord, TimerSubject } from '@/lib/types'
import { useTimerStore } from '@/stores/timerStore'
import { cn } from '@/lib/utils'
import { SUBJECT_VISUALS } from '@/lib/subjectVisuals'
import { DEFAULT_DATA_PAGE_SIZE, getDataPageCount, paginateItems } from '@/lib/dataView'
import {
  filterAndSortTimerRecords,
  type TimerRecordSortOrder,
} from '@/lib/timerRecordView'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DataPagination } from '@/components/ui/data-pagination'
import { DataToolbar } from '@/components/ui/data-toolbar'
import { EmptyState } from '@/components/ui/empty-state'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { DeleteConfirmDialog, EditRecordDialog } from './TimerDialogs'
import {
  formatDateCN,
  formatDuration,
  SORT_LABELS,
  SUBJECT_CONFIG,
} from './timerConstants'
import { useWorkspaceConfig } from '@/features/workspace/useWorkspaceConfig'
import { useWorkspaceBucketStore } from '@/features/workspace/workspaceBucketStore'
import { filterRecordsByProfile } from '@/features/workspace/workspaceBuckets'

// ===== 练习记录列表 =====
export function RecordList({ onAdd }: { onAdd: () => void }) {
  const rawRecords = useTimerStore((s) => s.records)
  const deleteRecord = useTimerStore((s) => s.deleteRecord)
  const workspaceConfig = useWorkspaceConfig()
  const profileBuckets = useWorkspaceBucketStore((s) => s.buckets)
  const records = useMemo(
    () => filterRecordsByProfile(rawRecords, 'timer_record', workspaceConfig.profileId, profileBuckets),
    [rawRecords, workspaceConfig.profileId, profileBuckets],
  )
  const subjectLabel = (subject: TimerSubject) => workspaceConfig.subjectLabels[subject]

  const [searchQuery, setSearchQuery] = useState('')
  const [subjectFilter, setSubjectFilter] = useState<TimerSubject | 'all'>('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [sortOrder, setSortOrder] = useState<TimerRecordSortOrder>('newest')
  const [currentPage, setCurrentPage] = useState(1)

  const filteredRecords = useMemo(
    () => filterAndSortTimerRecords(records, {
      searchQuery,
      subject: subjectFilter,
      dateFrom,
      dateTo,
      sortOrder,
    }),
    [records, searchQuery, subjectFilter, dateFrom, dateTo, sortOrder],
  )

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    subjectFilter !== 'all' ||
    Boolean(dateFrom) ||
    Boolean(dateTo) ||
    sortOrder !== 'newest'
  const dateRangeInvalid = Boolean(dateFrom && dateTo && dateFrom > dateTo)
  const totalPages = getDataPageCount(filteredRecords.length)
  const resolvedPage = Math.min(currentPage, totalPages)
  const paginatedRecords = useMemo(
    () => paginateItems(filteredRecords, resolvedPage),
    [filteredRecords, resolvedPage],
  )

  useEffect(() => {
    setCurrentPage(1)
  }, [searchQuery, subjectFilter, dateFrom, dateTo, sortOrder])

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages)
  }, [currentPage, totalPages])

  // 编辑弹窗状态
  const [editTarget, setEditTarget] = useState<TimerRecord | null>(null)
  const [editDialogOpen, setEditDialogOpen] = useState(false)

  // 删除弹窗状态
  const [deleteTarget, setDeleteTarget] = useState<TimerRecord | null>(null)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const deletingRef = useRef(false)

  const handleEdit = (record: TimerRecord) => {
    setEditTarget(record)
    setEditDialogOpen(true)
  }

  const handleDeleteClick = (record: TimerRecord) => {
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
        window.alert(result.error?.message ?? '练习记录暂时无法删除，请稍后重试。')
        return
      }
      setDeleteDialogOpen(false)
      setDeleteTarget(null)
    } finally {
      deletingRef.current = false
      setIsDeleting(false)
    }
  }

  const clearFilters = () => {
    setSearchQuery('')
    setSubjectFilter('all')
    setDateFrom('')
    setDateTo('')
    setSortOrder('newest')
  }

  return (
    <>
      <section className="space-y-4" aria-labelledby="timer-records-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">Practice history</p>
            <h2 id="timer-records-heading" className="mt-1 text-lg font-semibold tracking-tight md:text-xl">练习记录</h2>
            <p className="mt-1 text-sm text-muted-foreground">回顾每次专注时长、练习科目和心得。</p>
          </div>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            共 <span className="font-medium tabular-nums text-foreground">{filteredRecords.length}</span> 条记录
          </p>
        </div>

        <DataToolbar
          aria-label="筛选计时练习记录"
          mobileFilterTitle="筛选计时练习记录"
          mobileFilterCount={
            Number(subjectFilter !== 'all')
            + Number(sortOrder !== 'newest')
            + Number(Boolean(dateFrom))
            + Number(Boolean(dateTo))
          }
          search={(
            <div className="space-y-1.5">
              <Label htmlFor="timer-record-search" className="text-xs text-muted-foreground">搜索</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  id="timer-record-search"
                  type="search"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="搜索备注或日期"
                  className="pl-8"
                />
              </div>
            </div>
          )}
          filters={(
            <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="timer-subject-filter" className="text-xs text-muted-foreground">科目</Label>
                <Select
                  value={subjectFilter}
                  onValueChange={(value) => value && setSubjectFilter(value as TimerSubject | 'all')}
                >
                  <SelectTrigger id="timer-subject-filter" className="w-full">
                    <SelectValue>
                      {subjectFilter === 'all' ? '全部科目' : subjectLabel(subjectFilter)}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">全部科目</SelectItem>
                    {(Object.keys(SUBJECT_CONFIG) as TimerSubject[]).map((subject) => (
                      <SelectItem key={subject} value={subject}>{subjectLabel(subject)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="timer-sort-order" className="text-xs text-muted-foreground">排序</Label>
                <Select
                  value={sortOrder}
                  onValueChange={(value) => value && setSortOrder(value as TimerRecordSortOrder)}
                >
                  <SelectTrigger id="timer-sort-order" className="w-full">
                    <SelectValue>{SORT_LABELS[sortOrder]}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.entries(SORT_LABELS) as Array<[TimerRecordSortOrder, string]>).map(([value, label]) => (
                      <SelectItem key={value} value={value}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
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
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="timer-date-from" className="text-xs text-muted-foreground">开始日期</Label>
              <Input
                id="timer-date-from"
                type="date"
                value={dateFrom}
                max={dateTo || undefined}
                aria-invalid={dateRangeInvalid}
                onChange={(event) => setDateFrom(event.target.value)}
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="timer-date-to" className="text-xs text-muted-foreground">结束日期</Label>
              <Input
                id="timer-date-to"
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

        {paginatedRecords.length === 0 ? (
          records.length === 0 ? (
            <EmptyState
              scene="timer"
              title="还没有计时练习记录"
              description="开始一次计时练习，或手动补录今天的专注时长。"
              action={(
                <Button type="button" onClick={onAdd}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  添加第一条记录
                </Button>
              )}
            />
          ) : (
            <EmptyState
              scene="timer"
              title="没有匹配的记录"
              description="试试调整关键词、科目或日期范围。"
              action={hasActiveFilters ? (
                <Button type="button" variant="outline" onClick={clearFilters}>
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  清空筛选
                </Button>
              ) : undefined}
            />
          )
        ) : (
          <Card className="py-0">
            <div className="hidden max-h-[65vh] overflow-auto lg:block">
              <table className="w-full min-w-[720px] table-fixed border-collapse text-sm">
                <caption className="sr-only">计时练习历史记录</caption>
                <colgroup>
                  <col className="w-28" />
                  <col className="w-32" />
                  <col className="w-32" />
                  <col />
                  <col className="w-24" />
                </colgroup>
                <thead className="sticky top-0 z-10 bg-card/95 text-xs text-muted-foreground shadow-[0_1px_0_0_var(--border)] backdrop-blur">
                  <tr>
                    <th scope="col" className="px-4 py-3 text-left font-medium">日期</th>
                    <th scope="col" className="px-4 py-3 text-left font-medium">科目</th>
                    <th scope="col" className="px-4 py-3 text-left font-medium">时长</th>
                    <th scope="col" className="px-4 py-3 text-left font-medium">内容 / 心得</th>
                    <th scope="col" className="px-4 py-3 text-right font-medium"><span className="sr-only">操作</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {paginatedRecords.map((record) => {
                    const config = SUBJECT_CONFIG[record.subject]
                    return (
                      <tr key={record.id} className="group/row transition-colors hover:bg-accent/50">
                        <td className="whitespace-nowrap px-4 py-3 font-medium">
                          <time dateTime={record.date} title={record.date}>{formatDateCN(record.date)}</time>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant="outline" className={cn('gap-1 border text-xs font-medium', config.badgeClass)}>
                            {config.icon}
                            {subjectLabel(record.subject)}
                          </Badge>
                        </td>
                        <td className={cn('whitespace-nowrap px-4 py-3 font-semibold tabular-nums', SUBJECT_VISUALS[record.subject].textClass)}>
                          {formatDuration(record.duration)}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          <p className="truncate" title={record.note}>{record.note || '—'}</p>
                        </td>
                        <td className="px-4 py-2 text-right">
                          <div className="flex justify-end gap-0.5">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => handleEdit(record)}
                              className="h-8 w-8"
                              aria-label={`编辑 ${record.date} ${subjectLabel(record.subject)}计时记录`}
                            >
                              <Pencil className="size-3.5" aria-hidden="true" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => handleDeleteClick(record)}
                              className="h-8 w-8"
                              aria-label={`删除 ${record.date} ${subjectLabel(record.subject)}计时记录`}
                            >
                              <Trash2 className="size-3.5 text-destructive" aria-hidden="true" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <ul className="divide-y divide-border lg:hidden" aria-label="计时练习历史记录">
              {paginatedRecords.map((record) => {
                const config = SUBJECT_CONFIG[record.subject]
                return (
                  <li key={record.id} className="px-3 py-3 transition-colors hover:bg-accent/50 sm:px-4">
                    <article className="space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <time dateTime={record.date} className="text-sm font-medium">{formatDateCN(record.date)}</time>
                            <Badge variant="outline" className={cn('gap-1 border text-xs font-medium', config.badgeClass)}>
                              {config.icon}
                              {config.label}
                            </Badge>
                          </div>
                          {record.note && (
                            <p className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">{record.note}</p>
                          )}
                        </div>
                        <span className={cn('shrink-0 text-base font-bold tabular-nums', SUBJECT_VISUALS[record.subject].textClass)}>
                          {formatDuration(record.duration)}
                        </span>
                      </div>
                      <div className="flex justify-end gap-1 border-t border-border/60 pt-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleEdit(record)}
                          aria-label={`编辑 ${record.date} ${subjectLabel(record.subject)}计时记录`}
                        >
                          <Pencil className="size-3.5" aria-hidden="true" />
                          编辑
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeleteClick(record)}
                          aria-label={`删除 ${record.date} ${subjectLabel(record.subject)}计时记录`}
                        >
                          <Trash2 className="size-3.5 text-destructive" aria-hidden="true" />
                          删除
                        </Button>
                      </div>
                    </article>
                  </li>
                )
              })}
            </ul>
          </Card>
        )}

        <DataPagination
          currentPage={resolvedPage}
          totalPages={totalPages}
          totalItems={filteredRecords.length}
          onPageChange={setCurrentPage}
          itemLabel="条记录"
          aria-label="计时练习记录分页"
        />
      </section>

      {/* 编辑弹窗 */}
      <EditRecordDialog
        open={editDialogOpen}
        onOpenChange={setEditDialogOpen}
        record={editTarget}
      />

      {/* 删除确认弹窗 */}
      <DeleteConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        onConfirm={handleDeleteConfirm}
        recordTitle={deleteTarget ? `${subjectLabel(deleteTarget.subject)} ${deleteTarget.date}` : '该条记录'}
        pending={isDeleting}
      />
    </>
  )
}
