import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import type { PlanExecution, StudyPlan } from '@/lib/types'
import { usePlanStore } from '@/stores/planStore'
import { useAiArtifactStore } from '@/stores/aiArtifactStore'
import { listAiArtifactsForAccess } from '@/ai/artifactRepository'
import { useAiArtifactAccess } from '@/ai/useAiArtifactAccess'
import {
  learnerAiTaskCoordinator,
  learnerAiTaskKey,
  learnerAiTaskScopeKey,
  useLearnerAiTaskState,
} from '@/ai/learnerAiTaskCoordinator'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { DataPagination } from '@/components/ui/data-pagination'
import { DataToolbar } from '@/components/ui/data-toolbar'
import { Input } from '@/components/ui/input'
import { MetricGroup } from '@/components/ui/metric-group'
import { PageHeader } from '@/components/ui/page-header'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select'
import {
  AlertCircle,
  CheckCircle,
  Circle,
  Clock3,
  ListTodo,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
} from 'lucide-react'
import { EmptyState } from '@/components/ui/empty-state'
import { createCurrentLearningContext } from '@/ai/runtimeContext'
import { useAIPrivacyStore } from '@/stores/aiPrivacyStore'
import { PLAN_CATEGORY_OPTIONS } from '@/lib/constants'
import { useWorkspaceConfig } from '@/features/workspace/useWorkspaceConfig'
import { useWorkspaceBucketStore } from '@/features/workspace/workspaceBucketStore'
import { filterRecordsByProfile } from '@/features/workspace/workspaceBuckets'
import { getWorkspaceSubjectLabel } from '@/features/workspace/workspaceConfig'
import { DEFAULT_DATA_PAGE_SIZE, getDataPageCount, paginateItems } from '@/lib/dataView'
import { addLocalDays, isLocalDate } from '@/lib/localDate'
import { isVocabularyPlan } from '@/lib/planOwnership'
import {
  filterAndSortPlans,
  indexLatestPlanExecutionsForDate,
  isPlanScheduledForDate,
  type PlanCategoryFilter,
  type PlanFrequencyFilter,
  type PlanSortOrder,
  type PlanStatusFilter,
} from '@/lib/planView'
import { getPlanFrequency, getPlanScheduleFields } from './Plans.presentation'
import { createWordsHubHref } from '@/features/words-plan-intent/wordsHub'
import { useWordsPlanReceipts } from '@/features/words-plan-intent/useWordsPlanReceipts'
import {
  FREQUENCY_LABELS,
  getTodayStr,
  SORT_LABELS,
  STATUS_LABELS,
} from '@/features/plans/planConstants'
import { ScheduleOverview } from '@/features/plans/PlanScheduleOverview'
import { PlanList } from '@/features/plans/PlanList'
import { PlanFormDialog } from '@/features/plans/PlanFormDialog'
import {
  PlanAiGeneratorDialog,
  PlanDeleteDialog,
  PlanDetailDialog,
} from '@/features/plans/PlanDialogs'

export default function Plans() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const workspaceConfig = useWorkspaceConfig()
  const profileBuckets = useWorkspaceBucketStore((s) => s.buckets)
  const rawPlans = usePlanStore((s) => s.plans)
  const plans = useMemo(
    () => filterRecordsByProfile(rawPlans, 'study_plan', workspaceConfig.profileId, profileBuckets),
    [rawPlans, workspaceConfig.profileId, profileBuckets],
  )
  const executions = usePlanStore((s) => s.executions)
  const artifactAccess = useAiArtifactAccess()
  const scopeKey = learnerAiTaskScopeKey(artifactAccess)
  const planDraftTaskKey = scopeKey
    ? learnerAiTaskKey('plan_draft', scopeKey, 'plans')
    : null
  const { openRequestedTaskKey } = useLearnerAiTaskState()
  const artifactRecords = useAiArtifactStore((state) => state.artifacts)
  const learningAnalysisCount = useMemo(
    () => listAiArtifactsForAccess(artifactRecords, artifactAccess, 'learning_analysis').length,
    [artifactAccess, artifactRecords],
  )
  const updatePlan = usePlanStore((s) => s.updatePlan)
  const deletePlan = usePlanStore((s) => s.deletePlan)
  const setExecutionForDate = usePlanStore((s) => s.setExecutionForDate)
  const aiDefaultRangeDays = useAIPrivacyStore((s) => s.defaultRangeDays)
  const includePriorAIArtifacts = useAIPrivacyStore((s) => s.includePriorAIArtifacts)
  const vocabularyTemplatePreview = import.meta.env.DEV
    && typeof window !== 'undefined'
    && new URLSearchParams(window.location.search).get('preview') === 'vocabulary-template'

  const [formOpen, setFormOpen] = useState(false)
  const [editingPlan, setEditingPlan] = useState<StudyPlan | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [aiOpen, setAiOpen] = useState(false)
  const [planDetailOpen, setPlanDetailOpen] = useState(false)
  const [selectedPlan, setSelectedPlan] = useState<StudyPlan | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<PlanStatusFilter>('all')
  const [categoryFilter, setCategoryFilter] = useState<PlanCategoryFilter>('all')
  const [frequencyFilter, setFrequencyFilter] = useState<PlanFrequencyFilter>('all')
  const [sortOrder, setSortOrder] = useState<PlanSortOrder>('newest')
  const [currentPage, setCurrentPage] = useState(1)
  const [planMutationError, setPlanMutationError] = useState('')
  const [mutatingPlanIds, setMutatingPlanIds] = useState<Set<string>>(new Set())
  const [deleteSaving, setDeleteSaving] = useState(false)

  useEffect(() => {
    if (!import.meta.env.DEV || typeof window === 'undefined') return
    if (new URLSearchParams(window.location.search).get('preview') !== 'plan-intent') return
    navigate('/words?preview=words-hub&open=plan-intent', { replace: true })
  }, [navigate])

  useEffect(() => {
    if (!import.meta.env.DEV || typeof window === 'undefined') return
    if (new URLSearchParams(window.location.search).get('preview') !== 'vocabulary-template') return
    const now = new Date().toISOString()
    setSelectedPlan({
      id: 'preview-vocabulary-template-plan',
      title: '8月13日词汇计划',
      description: '目标由词汇中心维护；具体词书与单词在 Words 中确认。',
      category: 'vocabulary',
      frequency: 'once',
      scheduledDate: getTodayStr(),
      targetTime: '20:30',
      targetDuration: 25,
      targetCount: 30,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    })
    setPlanDetailOpen(true)
  }, [])

  useEffect(() => {
    if (!planDraftTaskKey || openRequestedTaskKey !== planDraftTaskKey) return
    setAiOpen(true)
    learnerAiTaskCoordinator.consumeOpenRequest(planDraftTaskKey)
  }, [openRequestedTaskKey, planDraftTaskKey])

  const createPlanSnapshot = useCallback(
    () => createCurrentLearningContext({ purpose: 'plan_draft' }),
    [],
  )

  const today = getTodayStr()
  const nextWeek = addLocalDays(today, 7)

  const activePlanCount = useMemo(() => plans.filter((plan) => plan.isActive).length, [plans])
  const pausedPlanCount = plans.length - activePlanCount

  // 今日待办按日历日期解析：单次任务不会被当成每日计划，重复计划也会尊重起止日期。
  const todayPlans = useMemo(() => {
    return plans
      .filter((plan) => isPlanScheduledForDate(plan, today))
      .sort((a, b) => (a.targetTime || '99:99').localeCompare(b.targetTime || '99:99'))
  }, [plans, today])

  // 今日执行记录映射（状态 + ID）
  const todayExecMap = useMemo(
    () => indexLatestPlanExecutionsForDate(executions, today),
    [executions, today],
  )

  const completedTodayCount = useMemo(
    () => todayPlans.filter((plan) => todayExecMap.get(plan.id)?.isCompleted).length,
    [todayExecMap, todayPlans],
  )

  const executionByPlanAndDate = useMemo(() => {
    const indexed = new Map<string, PlanExecution>()
    executions.forEach((execution) => {
      const key = `${execution.planId}\u0000${execution.date}`
      if (!indexed.has(key)) indexed.set(key, execution)
    })
    return indexed
  }, [executions])

  const overdueOncePlans = useMemo(() => plans
    .filter((plan) => {
      if (!plan.isActive || getPlanFrequency(plan) !== 'once') return false
      const { scheduledDate } = getPlanScheduleFields(plan)
      if (!scheduledDate || !isLocalDate(scheduledDate) || scheduledDate >= today) return false
      return !executionByPlanAndDate.get(`${plan.id}\u0000${scheduledDate}`)?.isCompleted
    })
    .sort((a, b) => (
      (getPlanScheduleFields(a).scheduledDate ?? '').localeCompare(getPlanScheduleFields(b).scheduledDate ?? '')
    )), [executionByPlanAndDate, plans, today])

  const upcomingOncePlans = useMemo(() => plans
    .filter((plan) => {
      if (!plan.isActive || getPlanFrequency(plan) !== 'once') return false
      const { scheduledDate } = getPlanScheduleFields(plan)
      return Boolean(scheduledDate && isLocalDate(scheduledDate) && scheduledDate > today && scheduledDate <= nextWeek)
    })
    .sort((a, b) => (
      (getPlanScheduleFields(a).scheduledDate ?? '').localeCompare(getPlanScheduleFields(b).scheduledDate ?? '')
    )), [nextWeek, plans, today])

  const filteredPlans = useMemo(
    () => filterAndSortPlans(plans, {
      searchQuery,
      status: statusFilter,
      category: categoryFilter,
      frequency: frequencyFilter,
      sortOrder,
    }),
    [plans, searchQuery, statusFilter, categoryFilter, frequencyFilter, sortOrder],
  )

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    statusFilter !== 'all' ||
    categoryFilter !== 'all' ||
    frequencyFilter !== 'all' ||
    sortOrder !== 'newest'
  const totalPages = getDataPageCount(filteredPlans.length)
  const resolvedPage = Math.min(currentPage, totalPages)
  const paginatedPlans = useMemo(
    () => paginateItems(filteredPlans, resolvedPage),
    [filteredPlans, resolvedPage],
  )
  const visibleVocabularyPlanIds = useMemo(
    () => [...new Set([
      ...paginatedPlans.filter(isVocabularyPlan).map(plan => plan.id),
      ...(selectedPlan && isVocabularyPlan(selectedPlan) ? [selectedPlan.id] : []),
      ...(vocabularyTemplatePreview ? ['preview-vocabulary-template-plan'] : []),
    ])],
    [paginatedPlans, selectedPlan, vocabularyTemplatePreview],
  )
  const vocabularyReceipts = useWordsPlanReceipts({
    userId: user?.id ?? null,
    sourceRefs: visibleVocabularyPlanIds,
    preview: vocabularyTemplatePreview,
    previewStatus: 'accepted',
  })

  useEffect(() => {
    setCurrentPage(1)
  }, [searchQuery, statusFilter, categoryFilter, frequencyFilter, sortOrder])

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages)
  }, [currentPage, totalPages])

  const togglePlanComplete = async (planId: string) => {
    if (mutatingPlanIds.has(planId)) return
    const exec = todayExecMap.get(planId)
    setMutatingPlanIds((current) => new Set(current).add(planId))
    setPlanMutationError('')
    try {
      const result = await setExecutionForDate({
        planId,
        date: today,
        isCompleted: !(exec?.isCompleted ?? false),
      })
      if (result.status === 'busy' || result.status === 'failed') {
        setPlanMutationError(result.error?.message || '计划状态暂时无法保存，请重试。')
      }
    } finally {
      setMutatingPlanIds((current) => {
        const next = new Set(current)
        next.delete(planId)
        return next
      })
    }
  }

  const showPlanDetail = (plan: StudyPlan) => {
    setSelectedPlan(plan)
    setPlanDetailOpen(true)
  }

  const openAdd = () => {
    setEditingPlan(null)
    setFormOpen(true)
  }

  const openEdit = (plan: StudyPlan) => {
    if (isVocabularyPlan(plan)) {
      setPlanDetailOpen(false)
      navigate(createWordsHubHref(plan.id))
      return
    }
    setEditingPlan(plan)
    setFormOpen(true)
  }

  const handleDelete = async () => {
    if (!deleteId || deleteSaving) return
    setDeleteSaving(true)
    setPlanMutationError('')
    try {
      const result = await deletePlan(deleteId)
      if (result.status === 'applied' || result.status === 'not_found') {
        setDeleteId(null)
      } else {
        setPlanMutationError(result.error?.message || '计划暂时无法删除，请重试。')
      }
    } finally {
      setDeleteSaving(false)
    }
  }

  const handleToggleActive = async (plan: StudyPlan) => {
    if (mutatingPlanIds.has(plan.id)) return
    setMutatingPlanIds((current) => new Set(current).add(plan.id))
    setPlanMutationError('')
    try {
      const result = await updatePlan(plan.id, { isActive: !plan.isActive })
      if (result.status === 'busy' || result.status === 'failed') {
        setPlanMutationError(result.error?.message || '计划状态暂时无法保存，请重试。')
      }
    } finally {
      setMutatingPlanIds((current) => {
        const next = new Set(current)
        next.delete(plan.id)
        return next
      })
    }
  }

  const clearFilters = () => {
    setSearchQuery('')
    setStatusFilter('all')
    setCategoryFilter('all')
    setFrequencyFilter('all')
    setSortOrder('newest')
    setCurrentPage(1)
  }

  return (
    <div className="space-y-5 md:space-y-6">
      <PageHeader
        eyebrow="Study routine"
        title="学习计划"
        description="安排单次任务与重复节奏，今天、近期和逾期事项一目了然。"
        actions={(
          <>
            <Button type="button" variant="outline" onClick={() => setAiOpen(true)}>
              <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
              AI 生成
            </Button>
            <Button type="button" onClick={openAdd}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              添加计划
            </Button>
          </>
        )}
      />

      {planMutationError && (
        <div className="flex items-start gap-2 rounded-xl border border-destructive/20 bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{planMutationError}</span>
        </div>
      )}

      <MetricGroup
        ariaLabel="学习计划概览"
        items={[
          { label: '全部计划', value: plans.length, description: '个', icon: <ListTodo /> },
          { label: '进行中', value: activePlanCount, description: '个', icon: <Play />, tone: 'primary' },
          { label: '今日待办', value: todayPlans.length, description: '项', icon: <Clock3 />, tone: 'warning' },
          {
            label: '今日完成',
            value: `${completedTodayCount}/${todayPlans.length}`,
            description: overdueOncePlans.length > 0
              ? `${overdueOncePlans.length} 项单次任务待处理`
              : pausedPlanCount > 0 ? `${pausedPlanCount} 个计划已暂停` : '没有待处理的逾期任务',
            icon: <CheckCircle />,
            tone: 'success',
          },
        ]}
      />

      {/* 今日待办 */}
      <Card size="sm">
        <CardContent>
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold md:text-base">
              <ListTodo className="h-4 w-4 text-primary" aria-hidden="true" />
              今日待办
            </h2>
            <span className="text-xs tabular-nums text-muted-foreground">
              {completedTodayCount} / {todayPlans.length} 已完成
            </span>
          </div>
          {todayPlans.length === 0 ? (
            <EmptyState
              scene="tasks"
              density="compact"
              title="今天没有待办任务"
              description={plans.length === 0 ? '创建第一个计划，安排你的每日任务' : '今日暂无安排，可在计划库中调整频率'}
              action={plans.length === 0 ? (
                <Button type="button" size="sm" onClick={openAdd}>
                  <Plus className="h-4 w-4" aria-hidden="true" />添加计划
                </Button>
              ) : undefined}
            />
          ) : (
            <ul className="space-y-2" aria-label="今日学习待办">
              {todayPlans.map((plan, index) => {
                const exec = todayExecMap.get(plan.id)
                const isCompleted = exec?.isCompleted ?? false
                return (
                  <li
                    key={plan.id}
                    className={cn(
                      `animate-stagger-up stagger-${Math.min(index + 1, 6)} flex w-full items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors`,
                      isCompleted
                        ? 'border-success-border bg-success-surface'
                        : 'border-border bg-background hover:bg-accent active:bg-accent/80'
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => void togglePlanComplete(plan.id)}
                      disabled={mutatingPlanIds.has(plan.id)}
                      className="-ml-0.5 shrink-0 rounded-md p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      aria-label={isCompleted ? `将「${plan.title}」标记为未完成` : `将「${plan.title}」标记为已完成`}
                      aria-pressed={isCompleted}
                    >
                      {isCompleted ? (
                        <CheckCircle className="h-5 w-5 text-success" aria-hidden="true" />
                      ) : (
                        <Circle className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => showPlanDetail(plan)}
                      className={cn(
                        'min-w-0 flex-1 rounded-sm text-left text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        isCompleted && 'line-through text-muted-foreground'
                      )}
                      aria-label={`查看计划详情：${plan.title}`}
                    >
                      <span className="block truncate">{plan.title}</span>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {plan.targetTime && (
                        <time className="text-xs font-medium tabular-nums text-primary" dateTime={plan.targetTime}>
                          {plan.targetTime}
                        </time>
                      )}
                      <Badge variant="outline" className="hidden shrink-0 text-xs sm:inline-flex">
                        {FREQUENCY_LABELS[getPlanFrequency(plan)]}
                      </Badge>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <ScheduleOverview
        overduePlans={overdueOncePlans}
        upcomingPlans={upcomingOncePlans}
        onShowDetail={showPlanDetail}
        onEdit={openEdit}
      />

      <section className="space-y-4" aria-labelledby="plan-library-title">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="plan-library-title" className="text-[15px] font-semibold md:text-base">所有计划</h2>
            <p className="mt-1 text-sm text-muted-foreground">查找、调整或暂停单次任务与重复安排</p>
          </div>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            共 <span className="font-medium tabular-nums text-foreground">{filteredPlans.length}</span> 个计划
          </p>
        </div>

        <DataToolbar
          aria-label="筛选学习计划"
          mobileFilterTitle="筛选学习计划"
          mobileFilterCount={
            Number(statusFilter !== 'all')
            + Number(categoryFilter !== 'all')
            + Number(frequencyFilter !== 'all')
            + Number(sortOrder !== 'newest')
          }
          search={(
            <div className="space-y-1.5">
              <Label htmlFor="plan-search" className="text-xs text-muted-foreground">搜索</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  id="plan-search"
                  type="search"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="搜索计划名称或内容"
                  className="pl-8"
                />
              </div>
            </div>
          )}
          filters={(
            <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="plan-status-filter" className="text-xs text-muted-foreground">状态</Label>
                <Select value={statusFilter} onValueChange={(value) => value && setStatusFilter(value as PlanStatusFilter)}>
                  <SelectTrigger id="plan-status-filter" className="w-full">
                    <SelectValue>{STATUS_LABELS[statusFilter]}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.entries(STATUS_LABELS) as Array<[PlanStatusFilter, string]>).map(([value, label]) => (
                      <SelectItem key={value} value={value}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="plan-category-filter" className="text-xs text-muted-foreground">分类</Label>
                <Select value={categoryFilter} onValueChange={(value) => value && setCategoryFilter(value as PlanCategoryFilter)}>
                  <SelectTrigger id="plan-category-filter" className="w-full">
                    <SelectValue>{categoryFilter === 'all' ? '全部分类' : getWorkspaceSubjectLabel(workspaceConfig, categoryFilter)}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">全部分类</SelectItem>
                    {PLAN_CATEGORY_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>{getWorkspaceSubjectLabel(workspaceConfig, option.value)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="plan-frequency-filter" className="text-xs text-muted-foreground">频率</Label>
                <Select value={frequencyFilter} onValueChange={(value) => value && setFrequencyFilter(value as PlanFrequencyFilter)}>
                  <SelectTrigger id="plan-frequency-filter" className="w-full">
                    <SelectValue>{frequencyFilter === 'all' ? '全部频率' : FREQUENCY_LABELS[frequencyFilter]}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">全部频率</SelectItem>
                    <SelectItem value="once">单次任务</SelectItem>
                    <SelectItem value="daily">每日</SelectItem>
                    <SelectItem value="weekly">每周</SelectItem>
                    <SelectItem value="custom">自定义</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="plan-sort-order" className="text-xs text-muted-foreground">排序</Label>
                <Select value={sortOrder} onValueChange={(value) => value && setSortOrder(value as PlanSortOrder)}>
                  <SelectTrigger id="plan-sort-order" className="w-full">
                    <SelectValue>{SORT_LABELS[sortOrder]}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.entries(SORT_LABELS) as Array<[PlanSortOrder, string]>).map(([value, label]) => (
                      <SelectItem key={value} value={value}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
          actions={(
            <Button type="button" variant="outline" onClick={clearFilters} disabled={!hasActiveFilters}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              清空筛选
            </Button>
          )}
          summary={(
            <span>
              找到 <strong className="font-semibold tabular-nums text-foreground">{filteredPlans.length}</strong> 个计划，每页最多 {DEFAULT_DATA_PAGE_SIZE} 个
            </span>
          )}
        />

        <PlanList
          plans={paginatedPlans}
          wordsReceipts={vocabularyReceipts.receipts}
          hasAnyPlans={plans.length > 0}
          hasActiveFilters={hasActiveFilters}
          onAdd={openAdd}
          onClearFilters={clearFilters}
          onShowDetail={showPlanDetail}
          onToggleActive={(plan) => { void handleToggleActive(plan) }}
          onEdit={openEdit}
          onDelete={(plan) => setDeleteId(plan.id)}
        />

        <DataPagination
          currentPage={resolvedPage}
          totalPages={totalPages}
          totalItems={filteredPlans.length}
          onPageChange={setCurrentPage}
          itemLabel="个"
          aria-label="学习计划分页"
        />
      </section>

      <PlanFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        editingPlan={editingPlan}
        today={today}
        executions={executions}
        onMutationError={setPlanMutationError}
        onNavigateWords={() => navigate('/words')}
      />

      <PlanDeleteDialog
        open={!!deleteId}
        onOpenChange={(open) => !open && setDeleteId(null)}
        saving={deleteSaving}
        onConfirm={() => void handleDelete()}
      />

      <PlanAiGeneratorDialog
        open={aiOpen}
        onOpenChange={setAiOpen}
        aiDefaultRangeDays={aiDefaultRangeDays}
        learningAnalysisCount={learningAnalysisCount}
        includePriorAIArtifacts={includePriorAIArtifacts}
        createPlanSnapshot={createPlanSnapshot}
      />

      <PlanDetailDialog
        open={planDetailOpen}
        onOpenChange={setPlanDetailOpen}
        plan={selectedPlan}
        receipt={selectedPlan ? vocabularyReceipts.receipts.get(selectedPlan.id) : undefined}
        receiptLoading={vocabularyReceipts.loading}
        receiptError={vocabularyReceipts.error}
        onRefreshReceipt={() => { void vocabularyReceipts.refresh() }}
        onNavigateWordsHub={(planId) => {
          setPlanDetailOpen(false)
          navigate(createWordsHubHref(planId))
        }}
      />
    </div>
  )
}
