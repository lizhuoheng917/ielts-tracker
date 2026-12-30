import { useMemo } from 'react'
import { PencilIcon, PlusIcon, RotateCcw, TrashIcon } from 'lucide-react'
import type { PracticeRecord, PracticeType } from '@/lib/types'
import { usePracticeStore } from '@/stores/practiceStore'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { MetricGroup } from '@/components/ui/metric-group'
import {
  formatDateCN,
  formatDuration,
  TYPE_COLOR_MAP,
} from './practiceHelpers'
import { useWorkspaceConfig } from '@/features/workspace/useWorkspaceConfig'
import { useWorkspaceBucketStore } from '@/features/workspace/workspaceBucketStore'
import { filterRecordsByProfile } from '@/features/workspace/workspaceBuckets'
import {
  decodeScoreFromStorage,
  formatWorkspaceScore,
  getScoreScaleMeta,
} from '@/features/workspace/workspaceConfig'

// ===== 统计摘要卡片 =====
export function StatsSummary({ type }: { type: PracticeType }) {
  const workspaceConfig = useWorkspaceConfig()
  const typeLabel = workspaceConfig.subjectLabels[type]
  const scale = workspaceConfig.subjectScoreScales[type]
  const scaleMeta = getScoreScaleMeta(scale)
  const rawRecords = usePracticeStore((s) => s.records)
  const profileBuckets = useWorkspaceBucketStore((s) => s.buckets)
  const records = useMemo(
    () => filterRecordsByProfile(rawRecords, 'practice_record', workspaceConfig.profileId, profileBuckets)
      .filter((r) => r.type === type),
    [rawRecords, profileBuckets, workspaceConfig.profileId, type],
  )

  const count = records.length
  const totalDuration = records.reduce((sum, r) => sum + r.duration, 0)
  const scoredValues = scale === 'none'
    ? []
    : records
        .map((r) => decodeScoreFromStorage(r.score, scale))
        .filter((v): v is number => typeof v === 'number' && v > 0)
  const avgScore =
    scoredValues.length > 0
      ? scoredValues.reduce((sum, v) => sum + v, 0) / scoredValues.length
      : undefined

  return (
    <MetricGroup
      ariaLabel={`${typeLabel}模考概览`}
      columns={3}
      items={[
        {
          label: '平均分',
          value: avgScore !== undefined ? avgScore.toFixed(1) : '—',
          description: scale === 'none'
            ? '当前不计分'
            : avgScore !== undefined ? scaleMeta.shortLabel : '尚未评分',
          tone: type,
        },
        {
          label: '总时长',
          value: totalDuration > 0 ? formatDuration(totalDuration) : '—',
          description: '累计练习',
          tone: type,
        },
        {
          label: '练习次数',
          value: count > 0 ? count : '—',
          description: '条记录',
          tone: type,
        },
      ]}
    />
  )
}

// ===== 响应式记录视图 =====
export function PracticeRecordList({
  records,
  type,
  hasAnyRecords,
  hasActiveFilters,
  onAdd,
  onClearFilters,
  onEdit,
  onDelete,
}: {
  records: PracticeRecord[]
  type: PracticeType
  hasAnyRecords: boolean
  hasActiveFilters: boolean
  onAdd: () => void
  onClearFilters: () => void
  onEdit: (record: PracticeRecord) => void
  onDelete: (record: PracticeRecord) => void
}) {
  const workspaceConfig = useWorkspaceConfig()
  const typeLabel = workspaceConfig.subjectLabels[type]
  const scale = workspaceConfig.subjectScoreScales[type]
  const scaleMeta = getScoreScaleMeta(scale)
  const color = TYPE_COLOR_MAP[type]

  if (records.length === 0) {
    if (!hasAnyRecords) {
      return (
        <EmptyState
          scene="practice"
          title={`还没有${typeLabel}模考记录`}
          description="创建第一条记录，之后可以按主题、备注和日期快速回顾"
          action={(
            <Button type="button" onClick={onAdd}>
              <PlusIcon className="h-4 w-4" aria-hidden="true" />
              添加第一条记录
            </Button>
          )}
        />
      )
    }

    return (
      <EmptyState
        scene="practice"
        title="没有匹配的模考记录"
        description="试试调整关键词、日期范围或排序方式"
        action={hasActiveFilters ? (
          <Button type="button" variant="outline" onClick={onClearFilters}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            清空筛选
          </Button>
        ) : undefined}
      />
    )
  }

  const recordLabel = (record: PracticeRecord) =>
    `${record.date} ${record.topic || typeLabel}`

  return (
    <Card className="py-0">
      <div className="hidden max-h-[65vh] overflow-auto lg:block">
        <table className="w-full min-w-[780px] table-fixed border-collapse text-sm">
          <caption className="sr-only">{typeLabel}模考记录列表</caption>
          <colgroup>
            <col className="w-28" />
            <col className="w-48" />
            <col className="w-28" />
            <col className="w-24" />
            <col />
            <col className="w-24" />
          </colgroup>
          <thead className="sticky top-0 z-10 bg-card/95 text-xs text-muted-foreground shadow-[0_1px_0_0_var(--border)] backdrop-blur">
            <tr>
              <th scope="col" className="px-4 py-3 text-left font-medium">日期</th>
              <th scope="col" className="px-4 py-3 text-left font-medium">主题</th>
              <th scope="col" className="px-4 py-3 text-left font-medium">时长</th>
              <th scope="col" className="px-4 py-3 text-left font-medium">分数</th>
              <th scope="col" className="px-4 py-3 text-left font-medium">备注</th>
              <th scope="col" className="px-4 py-3 text-right font-medium">
                <span className="sr-only">操作</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {records.map((record) => (
              <tr key={record.id} className="group/row transition-colors hover:bg-accent/50">
                <td className="whitespace-nowrap px-4 py-3 font-medium">
                  <time dateTime={record.date} title={record.date}>{formatDateCN(record.date)}</time>
                </td>
                <td className="px-4 py-3">
                  <p className={cn('truncate font-medium', !record.topic && 'text-muted-foreground')} title={record.topic}>
                    {record.topic || '未填写主题'}
                  </p>
                </td>
                <td className="whitespace-nowrap px-4 py-3 tabular-nums text-muted-foreground">
                  {formatDuration(record.duration)}
                </td>
                <td className="whitespace-nowrap px-4 py-3 font-semibold tabular-nums" style={{ color }}>
                  {formatWorkspaceScore(record.score, scale)}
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
                      onClick={() => onEdit(record)}
                      className="h-8 w-8"
                      aria-label={`编辑 ${recordLabel(record)} 模考记录`}
                    >
                      <PencilIcon className="size-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => onDelete(record)}
                      className="h-8 w-8"
                      aria-label={`删除 ${recordLabel(record)} 模考记录`}
                    >
                      <TrashIcon className="size-3.5 text-destructive" aria-hidden="true" />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="divide-y divide-border lg:hidden" aria-label={`${typeLabel}模考记录列表`}>
        {records.map((record) => (
          <li key={record.id} className="px-3 py-3 transition-colors hover:bg-accent/50 sm:px-4">
            <article className="space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="size-2 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />
                    <time dateTime={record.date} className="text-xs text-muted-foreground">{formatDateCN(record.date)}</time>
                  </div>
                  <h3 className="mt-1 truncate text-[15px] font-semibold">
                    {record.topic || '未填写主题'}
                  </h3>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-lg font-bold tabular-nums" style={{ color }}>
                    {formatWorkspaceScore(record.score, scale)}
                  </p>
                  <p className="text-[11px] text-muted-foreground">{scaleMeta.shortLabel}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <span>时长 {formatDuration(record.duration)}</span>
                {record.note && <span className="line-clamp-1 min-w-0 flex-1">{record.note}</span>}
              </div>

              <div className="flex justify-end gap-1 border-t border-border/60 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onEdit(record)}
                  aria-label={`编辑 ${recordLabel(record)} 模考记录`}
                >
                  <PencilIcon className="size-3.5" aria-hidden="true" />
                  编辑
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onDelete(record)}
                  aria-label={`删除 ${recordLabel(record)} 模考记录`}
                  className="text-destructive hover:text-destructive"
                >
                  <TrashIcon className="size-3.5" aria-hidden="true" />
                  删除
                </Button>
              </div>
            </article>
          </li>
        ))}
      </ul>
    </Card>
  )
}
