import {
  ArrowUpRight,
  Clock3,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import type { LexiCrossProductHandoffV1 } from '@/contracts/lexiCrossProduct'
import type { StudyPlan } from '@/lib/types'
import { cn } from '@/lib/utils'
import { isVocabularyPlan } from '@/lib/planOwnership'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { WordsPlanReceiptBadge } from '@/features/words-plan-intent/WordsPlanReceiptStatus'
import {
  formatPlanSchedule,
  formatPlanTimeAndDuration,
  getPlanFrequency,
} from '@/pages/Plans.presentation'
import {
  FREQUENCY_LABELS,
  getCategoryBadgeClass,
} from './planConstants'
import { useWorkspaceConfig } from '@/features/workspace/useWorkspaceConfig'
import { getWorkspaceSubjectLabel } from '@/features/workspace/workspaceConfig'

export interface PlanListProps {
  plans: StudyPlan[]
  wordsReceipts: ReadonlyMap<string, LexiCrossProductHandoffV1>
  hasAnyPlans: boolean
  hasActiveFilters: boolean
  onAdd: () => void
  onClearFilters: () => void
  onShowDetail: (plan: StudyPlan) => void
  onToggleActive: (plan: StudyPlan) => void
  onEdit: (plan: StudyPlan) => void
  onDelete: (plan: StudyPlan) => void
}

export function PlanList({
  plans,
  wordsReceipts,
  hasAnyPlans,
  hasActiveFilters,
  onAdd,
  onClearFilters,
  onShowDetail,
  onToggleActive,
  onEdit,
  onDelete,
}: PlanListProps) {
  const workspaceConfig = useWorkspaceConfig()
  if (plans.length === 0) {
    if (!hasAnyPlans) {
      return (
        <EmptyState
          scene="plans"
          title="还没有创建学习计划"
          description="创建第一个学习计划，让每天的备考安排更有条理"
          action={(
            <Button type="button" onClick={onAdd}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              添加第一个计划
            </Button>
          )}
        />
      )
    }

    return (
      <EmptyState
        scene="plans"
        title="没有匹配的计划"
        description="试试调整关键词、状态、分类或频率"
        action={hasActiveFilters ? (
          <Button type="button" variant="outline" onClick={onClearFilters}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            清空筛选
          </Button>
        ) : undefined}
      />
    )
  }

  return (
    <Card className="py-0">
      <div className="hidden max-h-[65vh] overflow-auto lg:block">
        <table className="w-full min-w-[860px] table-fixed border-collapse text-sm">
          <caption className="sr-only">学习计划列表</caption>
          <colgroup>
            <col />
            <col className="w-28" />
            <col className="w-44" />
            <col className="w-40" />
            <col className="w-40" />
            <col className="w-32" />
          </colgroup>
          <thead className="sticky top-0 z-10 bg-card/95 text-xs text-muted-foreground shadow-[0_1px_0_0_var(--border)] backdrop-blur">
            <tr>
              <th scope="col" className="px-4 py-3 text-left font-medium">计划</th>
              <th scope="col" className="px-4 py-3 text-left font-medium">分类</th>
              <th scope="col" className="px-4 py-3 text-left font-medium">安排</th>
              <th scope="col" className="px-4 py-3 text-left font-medium">目标与时间</th>
              <th scope="col" className="px-4 py-3 text-left font-medium">状态</th>
              <th scope="col" className="px-4 py-3 text-right font-medium"><span className="sr-only">操作</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {plans.map((plan) => (
              <tr key={plan.id} className="group/row transition-colors hover:bg-accent/50">
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => onShowDetail(plan)}
                    className="block w-full rounded-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label={`查看计划详情：${plan.title}`}
                  >
                    <span className={cn('block truncate font-medium', !plan.isActive && 'text-muted-foreground')}>
                      {plan.title}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-muted-foreground" title={plan.description}>
                      {plan.description || '暂无计划说明'}
                    </span>
                  </button>
                </td>
                <td className="px-4 py-3">
                  <Badge variant="outline" className={cn('max-w-full text-xs', getCategoryBadgeClass(plan.category))}>
                    <span className="truncate">{getWorkspaceSubjectLabel(workspaceConfig, plan.category)}</span>
                  </Badge>
                </td>
                <td className="px-4 py-3">
                  <p className="font-medium">{FREQUENCY_LABELS[getPlanFrequency(plan)]}</p>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground" title={formatPlanSchedule(plan)}>
                    {formatPlanSchedule(plan)}
                  </p>
                </td>
                <td className="px-4 py-3 tabular-nums text-muted-foreground">
                  {formatPlanTimeAndDuration(plan)}
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-col items-start gap-1.5">
                    <Badge
                      variant="outline"
                      className={cn(
                        'text-xs',
                        plan.isActive
                          ? 'border-success-border bg-success-surface text-success'
                          : 'border-border bg-surface-subtle text-muted-foreground',
                      )}
                    >
                      {plan.isActive ? '使用中' : '已暂停'}
                    </Badge>
                    {isVocabularyPlan(plan) && (
                      <WordsPlanReceiptBadge receipt={wordsReceipts.get(plan.id)} />
                    )}
                  </div>
                </td>
                <td className="px-4 py-2 text-right">
                  <div className="flex justify-end gap-0.5">
                    {isVocabularyPlan(plan) ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => onEdit(plan)}
                        className="h-8 w-8 text-primary"
                        aria-label={`在词汇中心管理：${plan.title}`}
                      >
                        <ArrowUpRight className="size-3.5" aria-hidden="true" />
                      </Button>
                    ) : (
                      <>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => onToggleActive(plan)}
                          className={cn('h-8 w-8', plan.isActive ? 'text-warning' : 'text-success')}
                          aria-label={plan.isActive ? `暂停计划：${plan.title}` : `启用计划：${plan.title}`}
                        >
                          {plan.isActive ? <Pause className="size-3.5" aria-hidden="true" /> : <Play className="size-3.5" aria-hidden="true" />}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => onEdit(plan)}
                          className="h-8 w-8"
                          aria-label={`编辑计划：${plan.title}`}
                        >
                          <Pencil className="size-3.5" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => onDelete(plan)}
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          aria-label={`删除计划：${plan.title}`}
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </Button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="divide-y divide-border lg:hidden" aria-label="学习计划列表">
        {plans.map((plan) => (
          <li key={plan.id} className="px-3 py-3 transition-colors hover:bg-accent/50 sm:px-4">
            <article className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onShowDetail(plan)}
                  className="min-w-0 flex-1 rounded-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label={`查看计划详情：${plan.title}`}
                >
                  <span className={cn('block text-sm font-semibold', !plan.isActive && 'text-muted-foreground')}>
                    {plan.title}
                  </span>
                  {plan.description && (
                    <span className="mt-1 block line-clamp-2 text-sm leading-5 text-muted-foreground">
                      {plan.description}
                    </span>
                  )}
                </button>
                <Badge
                  variant="outline"
                  className={cn(
                    'shrink-0 text-xs',
                    plan.isActive
                      ? 'border-success-border bg-success-surface text-success'
                      : 'border-border bg-surface-subtle text-muted-foreground',
                  )}
                >
                  {plan.isActive ? '使用中' : '已暂停'}
                </Badge>
              </div>

              {isVocabularyPlan(plan) && wordsReceipts.has(plan.id) && (
                <WordsPlanReceiptBadge receipt={wordsReceipts.get(plan.id)} />
              )}

              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <Badge variant="outline" className={cn('text-xs', getCategoryBadgeClass(plan.category))}>
                  {getWorkspaceSubjectLabel(workspaceConfig, plan.category)}
                </Badge>
                <span>{FREQUENCY_LABELS[getPlanFrequency(plan)]}</span>
                <span>{formatPlanSchedule(plan)}</span>
                {plan.targetCount && (
                  <span>{plan.category === 'vocabulary' ? `${plan.targetCount} 词` : `目标 ${plan.targetCount}`}</span>
                )}
                {plan.targetTime && (
                  <span className="inline-flex items-center gap-1 font-medium tabular-nums text-primary">
                    <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
                    {plan.targetTime}
                  </span>
                )}
                {plan.targetDuration && <span>约 {plan.targetDuration} 分钟</span>}
              </div>

              <div className="flex flex-wrap justify-end gap-1 border-t border-border/60 pt-2">
                {isVocabularyPlan(plan) ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onEdit(plan)}
                    className="w-full text-primary sm:w-auto"
                    aria-label={`在词汇中心管理：${plan.title}`}
                  >
                    在词汇中心管理
                    <ArrowUpRight className="size-3.5" aria-hidden="true" />
                  </Button>
                ) : (
                  <>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => onToggleActive(plan)}
                      className={plan.isActive ? 'text-warning' : 'text-success'}
                      aria-label={plan.isActive ? `暂停计划：${plan.title}` : `启用计划：${plan.title}`}
                    >
                      {plan.isActive ? <Pause className="size-3.5" aria-hidden="true" /> : <Play className="size-3.5" aria-hidden="true" />}
                      {plan.isActive ? '暂停' : '启用'}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => onEdit(plan)}
                      aria-label={`编辑计划：${plan.title}`}
                    >
                      <Pencil className="size-3.5" aria-hidden="true" />编辑
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => onDelete(plan)}
                      className="text-destructive hover:text-destructive"
                      aria-label={`删除计划：${plan.title}`}
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />删除
                    </Button>
                  </>
                )}
              </div>
            </article>
          </li>
        ))}
      </ul>
    </Card>
  )
}
