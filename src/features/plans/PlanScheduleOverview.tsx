import { CalendarDays } from 'lucide-react'
import type { StudyPlan } from '@/lib/types'
import { cn } from '@/lib/utils'
import { isVocabularyPlan } from '@/lib/planOwnership'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { formatShortDate, getPlanScheduleFields } from '@/pages/Plans.presentation'

export interface ScheduleOverviewProps {
  overduePlans: StudyPlan[]
  upcomingPlans: StudyPlan[]
  onShowDetail: (plan: StudyPlan) => void
  onEdit: (plan: StudyPlan) => void
}

export function ScheduleOverview({
  overduePlans,
  upcomingPlans,
  onShowDetail,
  onEdit,
}: ScheduleOverviewProps) {
  if (overduePlans.length === 0 && upcomingPlans.length === 0) return null

  return (
    <Card size="sm">
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-[15px] font-semibold md:text-base">
              <CalendarDays className="h-4 w-4 text-primary" aria-hidden="true" />
              近期安排
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">仅显示需要改期或将在未来 7 天执行的单次任务</p>
          </div>
        </div>

        {overduePlans.length > 0 && (
          <section aria-labelledby="overdue-plan-title" className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 id="overdue-plan-title" className="text-sm font-semibold text-warning-foreground">已逾期</h3>
              <Badge variant="outline" className="border-warning-border bg-warning-surface text-xs text-warning-foreground">
                {overduePlans.length} 项待处理
              </Badge>
            </div>
            <ul className="space-y-2" aria-label="已逾期的单次任务">
              {overduePlans.slice(0, 3).map((plan) => (
                <ScheduleOverviewRow
                  key={plan.id}
                  plan={plan}
                  tone="overdue"
                  onShowDetail={onShowDetail}
                  onEdit={onEdit}
                />
              ))}
            </ul>
          </section>
        )}

        {upcomingPlans.length > 0 && (
          <section aria-labelledby="upcoming-plan-title" className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 id="upcoming-plan-title" className="text-sm font-semibold">未来 7 天</h3>
              <span className="text-xs text-muted-foreground">{upcomingPlans.length} 项单次任务</span>
            </div>
            <ul className="space-y-2" aria-label="未来七天的单次任务">
              {upcomingPlans.slice(0, 4).map((plan) => (
                <ScheduleOverviewRow
                  key={plan.id}
                  plan={plan}
                  tone="upcoming"
                  onShowDetail={onShowDetail}
                  onEdit={onEdit}
                />
              ))}
            </ul>
          </section>
        )}
      </CardContent>
    </Card>
  )
}

function ScheduleOverviewRow({
  plan,
  tone,
  onShowDetail,
  onEdit,
}: {
  plan: StudyPlan
  tone: 'overdue' | 'upcoming'
  onShowDetail: (plan: StudyPlan) => void
  onEdit: (plan: StudyPlan) => void
}) {
  const { scheduledDate } = getPlanScheduleFields(plan)
  return (
    <li
      className={cn(
        'flex items-center gap-2.5 rounded-lg border px-3 py-2.5',
        tone === 'overdue'
          ? 'border-warning-border bg-warning-surface/60'
          : 'border-border bg-surface-subtle',
      )}
    >
      <CalendarDays
        className={cn('h-4 w-4 shrink-0', tone === 'overdue' ? 'text-warning-foreground' : 'text-primary')}
        aria-hidden="true"
      />
      <button
        type="button"
        onClick={() => onShowDetail(plan)}
        className="min-w-0 flex-1 rounded-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={`查看计划详情：${plan.title}`}
      >
        <span className="block truncate text-sm font-medium">{plan.title}</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">
          {formatShortDate(scheduledDate)}{plan.targetTime ? ` · ${plan.targetTime}` : ''}
        </span>
      </button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => onEdit(plan)}
        className="shrink-0"
        aria-label={isVocabularyPlan(plan) ? `在词汇中心管理：${plan.title}` : `调整日期：${plan.title}`}
      >
        {isVocabularyPlan(plan) ? '管理' : '改期'}
      </Button>
    </li>
  )
}
