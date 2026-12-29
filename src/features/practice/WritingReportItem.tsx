import { useState } from 'react'
import { format } from 'date-fns'
import { ChevronDown, ChevronUp, Sparkles, TrashIcon } from 'lucide-react'
import type { WritingReport } from '@/stores/writingReportStore'
import { cn } from '@/lib/utils'
import { SafeAIContent } from '@/components/ai/SafeAIContent'

// ===== AI 写作批改报告项 =====
export function WritingReportItem({ report, onDelete }: { report: WritingReport; onDelete: () => void }) {
  const [expanded, setExpanded] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const scoreColor = (score: number) =>
    score >= 7 ? 'text-green-600 dark:text-green-400' :
    score >= 5 ? 'text-amber-600 dark:text-amber-400' :
    'text-red-600 dark:text-red-400'

  const handleDelete = () => {
    if (confirmDelete) {
      onDelete()
    } else {
      setConfirmDelete(true)
      setTimeout(() => setConfirmDelete(false), 3000)
    }
  }

  return (
    <div className="rounded-lg border border-border bg-background hover:bg-accent/50 transition-colors">
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        aria-expanded={expanded}
        aria-controls={`writing-report-${report.id}`}
        className="w-full flex items-center justify-between p-2 text-left"
      >
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-100 dark:bg-amber-900/50 shrink-0">
            <Sparkles className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium truncate">
              {report.essayType === 'task1' ? '小作文' : '大作文'}批改
            </p>
            <p className="text-[11px] text-muted-foreground">
              {format(new Date(report.createdAt), 'yyyy-MM-dd HH:mm')}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className={cn('text-base font-bold', scoreColor(report.scores.total))}>
            {report.scores.total}
          </span>
          {expanded ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
        </div>
      </button>

      {expanded && (
        <div id={`writing-report-${report.id}`} className="px-2 pb-2 border-t border-border">
          {/* 评分详情 */}
          <div className="grid grid-cols-4 gap-1.5 mt-2 mb-2">
            <div className="text-center">
              <p className="text-[10px] text-muted-foreground">TR/TA</p>
              <p className={cn('text-sm font-semibold', scoreColor(report.scores.tr_ta))}>{report.scores.tr_ta}</p>
            </div>
            <div className="text-center">
              <p className="text-[10px] text-muted-foreground">CC</p>
              <p className={cn('text-sm font-semibold', scoreColor(report.scores.cc))}>{report.scores.cc}</p>
            </div>
            <div className="text-center">
              <p className="text-[10px] text-muted-foreground">LR</p>
              <p className={cn('text-sm font-semibold', scoreColor(report.scores.lr))}>{report.scores.lr}</p>
            </div>
            <div className="text-center">
              <p className="text-[10px] text-muted-foreground">GRA</p>
              <p className={cn('text-sm font-semibold', scoreColor(report.scores.gra))}>{report.scores.gra}</p>
            </div>
          </div>

          {/* 点评 */}
          <div className="mb-2">
            <p className="text-[11px] font-medium text-muted-foreground mb-0.5">详细点评</p>
            <SafeAIContent content={report.feedback} className="mt-0.5" />
          </div>

          {/* 建议 */}
          <div className="mb-2">
            <p className="text-[11px] font-medium text-muted-foreground mb-0.5">总体建议</p>
            <ul className="text-sm space-y-0.5">
              {report.suggestions.map((s, i) => (
                <li key={i} className="flex items-start gap-1.5">
                  <span className="text-amber-500">•</span>
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* 原文预览 */}
          <div className="mb-2">
            <p className="text-[11px] font-medium text-muted-foreground mb-0.5">原文</p>
            <p className="text-xs text-muted-foreground line-clamp-2">{report.essayContent}</p>
          </div>

          {/* 删除按钮 */}
          <button
            type="button"
            onClick={handleDelete}
            aria-label={`${confirmDelete ? '确认删除' : '删除'}这份写作批改报告`}
            className={cn(
              'text-xs px-2 py-0.5 rounded transition-colors',
              confirmDelete
                ? 'bg-destructive text-destructive-foreground'
                : 'text-muted-foreground hover:text-destructive hover:bg-destructive/10'
            )}
          >
            <TrashIcon className="h-3 w-3 inline mr-1" />
            {confirmDelete ? '确认删除' : '删除'}
          </button>
        </div>
      )}
    </div>
  )
}
