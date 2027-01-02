import { useMemo, useState, useEffect, type ReactNode } from 'react'
import { differenceInCalendarDays } from 'date-fns'
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BarChart3,
  BookA,
  BookOpen,
  CalendarDays,
  CircleHelp,
  Cloud,
  CloudOff,
  Download,
  LoaderCircle,
  MessageCircleMore,
  Monitor,
  Moon,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Star,
  Sun,
  Target,
  Trash2,
  ListTodo,
  UserRound,
} from 'lucide-react'

import { useAuth } from '@/auth/authContext'
import { isNativeApp } from '@/lib/nativeRuntime'
import {
  checkForNativeUpdate,
  getNativeUpdateState,
  subscribeNativeUpdateState,
  type NativeUpdateState,
} from '@/lib/nativeAppUpdater'
import { useAccountDialog } from '@/components/account/accountDialogContext'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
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
import { PageHeader } from '@/components/ui/page-header'
import { SectionHeader } from '@/components/ui/section-header'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import { parseLocalDate } from '@/lib/localDate'
import { useAIPrivacyStore, type AIContextRangeDays } from '@/stores/aiPrivacyStore'
import { useSettingsStore } from '@/stores/settingsStore'
import { useTrackerSyncStatusStore } from '@/sync/trackerSyncStatusStore'
import { FeedbackDialog } from '@/features/support'
import { useTrackerOnboarding } from '@/features/onboarding/onboardingContext'
import { WorkspaceSettingsCard } from '@/features/workspace/WorkspaceSettingsCard'
import { NotificationsSettingsCard } from '@/components/notifications/NotificationsSettingsCard'
import { useWorkspaceConfig } from '@/features/workspace/useWorkspaceConfig'
import { MAX_COUNTDOWN_MILESTONES } from '@/features/workspace/workspaceConfig'
import {
  applyTrackerPwaUpdate,
  checkForTrackerPwaUpdate,
  triggerTrackerPwaInstall,
  useTrackerPwaRuntime,
} from '@/lib/pwaRuntime'
import {
  normalizeDashboardCardOrder,
  type DashboardCardId,
} from '@/features/dashboard/dashboardLayout'

const THEME_OPTIONS = [
  { value: 'light', label: '浅色', icon: Sun },
  { value: 'dark', label: '深色', icon: Moon },
  { value: 'system', label: '跟随系统', icon: Monitor },
] as const

const DASHBOARD_CARD_OPTIONS: Record<DashboardCardId, {
  title: string
  description: string
  icon: ReactNode
}> = {
  'words-summary': {
    title: '词汇学习摘要',
    description: 'Words 今日学习、掌握与待复习信息',
    icon: <BookA />,
  },
  'exam-countdown': {
    title: '考试倒计时',
    description: '目标考试日期与 90 天备考进度',
    icon: <CalendarDays />,
  },
  'ai-suggestions': {
    title: 'AI 学习建议',
    description: '根据学习记录生成可执行建议',
    icon: <Sparkles />,
  },
  'today-tasks': {
    title: '今日待办',
    description: '今天需要完成的学习计划',
    icon: <ListTodo />,
  },
  'recent-activity': {
    title: '最近活跃度',
    description: '过去 5 周的学习活跃情况',
    icon: <BarChart3 />,
  },
  'recent-achievements': {
    title: '最近成就',
    description: '近期解锁的学习里程碑',
    icon: <Target />,
  },
  'level-progress': {
    title: '等级与经验',
    description: '当前等级、经验与升级进度',
    icon: <Star />,
  },
  'latest-diary': {
    title: '最近学习日记',
    description: '最近一次学习记录与感受',
    icon: <BookOpen />,
  },
}

interface SettingRowProps {
  icon: ReactNode
  title: ReactNode
  description: ReactNode
  control: ReactNode
}

function SettingRow({ icon, title, description, control }: SettingRowProps) {
  return (
    <div className="flex min-h-16 items-center justify-between gap-4 rounded-xl border border-border/80 bg-background/70 px-3.5 py-3">
      <div className="flex min-w-0 items-start gap-3">
        <span
          aria-hidden="true"
          className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary [&>svg]:size-4"
        >
          {icon}
        </span>
        <div className="min-w-0">
          <p className="font-medium leading-5 text-foreground">{title}</p>
          <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{description}</p>
        </div>
      </div>
      <div className="shrink-0">{control}</div>
    </div>
  )
}

export default function Settings() {
  const { status: authStatus, user, managedAiDataBinding } = useAuth()
  const { openAccountDialog } = useAccountDialog()
  const { openOnboardingReplay } = useTrackerOnboarding()
  const trackerSyncStatus = useTrackerSyncStatusStore()

  const examDate = useSettingsStore((state) => state.examDate)
  const setExamDate = useSettingsStore((state) => state.setExamDate)
  const clearExamDate = useSettingsStore((state) => state.clearExamDate)
  const workspaceConfig = useWorkspaceConfig()
  const setPrimaryGoalTitle = useSettingsStore((state) => state.setPrimaryGoalTitle)
  const addCountdownMilestone = useSettingsStore((state) => state.addCountdownMilestone)
  const removeCountdownMilestone = useSettingsStore((state) => state.removeCountdownMilestone)
  const [milestoneTitleDraft, setMilestoneTitleDraft] = useState('')
  const [milestoneDateDraft, setMilestoneDateDraft] = useState('')
  const dashboardCardOrder = useSettingsStore((state) => state.dashboardCardOrder)
  const dashboardCardVisibility = useSettingsStore((state) => state.dashboardCardVisibility)
  const setDashboardCardVisibility = useSettingsStore((state) => state.setDashboardCardVisibility)
  const moveDashboardCard = useSettingsStore((state) => state.moveDashboardCard)
  const resetDashboardCards = useSettingsStore((state) => state.resetDashboardCards)
  const theme = useSettingsStore((state) => state.theme)
  const setTheme = useSettingsStore((state) => state.setTheme)

  const aiDefaultRangeDays = useAIPrivacyStore((state) => state.defaultRangeDays)
  const includeDiaryExcerpts = useAIPrivacyStore((state) => state.includeDiaryExcerpts)
  const includePriorAIArtifacts = useAIPrivacyStore((state) => state.includePriorAIArtifacts)
  const setAiDefaultRangeDays = useAIPrivacyStore((state) => state.setDefaultRangeDays)
  const setIncludeDiaryExcerpts = useAIPrivacyStore((state) => state.setIncludeDiaryExcerpts)
  const setIncludePriorAIArtifacts = useAIPrivacyStore((state) => state.setIncludePriorAIArtifacts)

  const [aiHelpDialogOpen, setAiHelpDialogOpen] = useState(false)
  const [homepagePersonalizationOpen, setHomepagePersonalizationOpen] = useState(false)
  const [examGoalsDialogOpen, setExamGoalsDialogOpen] = useState(false)
  const [feedbackDialogOpen, setFeedbackDialogOpen] = useState(false)

  const visibleDashboardCardCount = Object.values(dashboardCardVisibility)
    .filter(Boolean).length

  const daysUntilExam = useMemo(() => {
    if (!examDate) return null
    const difference = differenceInCalendarDays(parseLocalDate(examDate), new Date())
    return difference >= 0 ? difference : 0
  }, [examDate])

  const accountDescription = user?.email
    ? `${user.email} · 已连接`
    : authStatus === 'signed-out'
      ? '登录后可同步学习记录并使用 Lexi AI'
      : authStatus === 'initializing'
        ? '正在确认账号状态'
        : '当前以本机模式使用'

  const syncPresentation = (() => {
    if (authStatus !== 'signed-in') {
      return { label: '仅本机', detail: '登录后可自动同步', tone: 'muted' as const }
    }
    if (managedAiDataBinding.status !== 'bound') {
      return { label: '待确认', detail: '请确认这台设备的记录归属', tone: 'muted' as const }
    }
    switch (trackerSyncStatus.phase) {
      case 'synced':
        return { label: '已同步', detail: '学习记录已保持一致', tone: 'success' as const }
      case 'syncing':
      case 'checking':
        return { label: '同步中', detail: '正在更新学习记录', tone: 'active' as const }
      case 'needs_choice':
        return { label: '需处理', detail: '考试日期有两个版本', tone: 'warning' as const }
      case 'partial':
        return {
          label: '部分同步',
          detail: trackerSyncStatus.detail || '部分学习记录暂未同步',
          tone: 'warning' as const,
        }
      case 'error':
        return { label: '待重试', detail: '会自动继续同步', tone: 'warning' as const }
      case 'offline':
        return { label: '离线', detail: '恢复网络后会自动同步', tone: 'muted' as const }
      case 'paused':
        return { label: '未开放', detail: '当前账号暂不可同步', tone: 'muted' as const }
      default:
        return { label: '检查中', detail: '正在确认同步状态', tone: 'active' as const }
    }
  })()

  const aiStatus = authStatus !== 'signed-in'
    ? '登录后即可使用 AI 分析'
    : managedAiDataBinding.status === 'bound'
      ? 'AI 已准备好'
      : managedAiDataBinding.status === 'unbound'
        ? '请先确认本机记录归属'
        : '请先处理账号状态'

  return (
    <div className="space-y-5 md:space-y-6">
      <PageHeader
        eyebrow="Preferences"
        title="设置"
        description="账号、目标、显示和 AI 数据权限。"
        icon={<SettingsIcon />}
        meta={(
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="size-3.5 text-success" aria-hidden="true" />
            Lexi AI 由服务端维护
          </span>
        )}
      />

      <section
        aria-labelledby="lexi-account-settings-title"
        className="rounded-xl border border-primary/15 bg-primary/[0.035] p-3.5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <UserRound className="size-4.5" />
            </span>
            <div className="min-w-0">
              <h2 id="lexi-account-settings-title" className="font-semibold leading-5 text-foreground">Lexi 账号</h2>
              <p className="mt-1 break-words text-xs leading-5 text-muted-foreground">{accountDescription}</p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={(event) => openAccountDialog(event.currentTarget)}
            className="min-h-10 w-full shrink-0 sm:w-auto"
          >
            {user ? '管理账号' : authStatus === 'signed-out' ? '登录账号' : '查看账号状态'}
          </Button>
        </div>

        <div
          role="status"
          aria-live="polite"
          className={cn(
            'mt-3 rounded-lg border px-3 py-2.5',
            syncPresentation.tone === 'success' && 'border-success/25 bg-success-surface/40',
            syncPresentation.tone === 'active' && 'border-primary/20 bg-primary/5',
            syncPresentation.tone === 'warning' && 'border-warning/30 bg-warning-surface/40',
            syncPresentation.tone === 'muted' && 'border-border/80 bg-muted/30',
          )}
        >
          <div className="flex items-center gap-2.5">
            <span className={cn(
              'grid size-7 shrink-0 place-items-center rounded-lg',
              syncPresentation.tone === 'success' ? 'bg-success/10 text-success' : 'bg-muted text-muted-foreground',
            )}>
              {trackerSyncStatus.phase === 'checking' || trackerSyncStatus.phase === 'syncing'
                ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                : trackerSyncStatus.phase === 'offline' || trackerSyncStatus.phase === 'paused'
                  ? <CloudOff className="size-4" aria-hidden="true" />
                  : <Cloud className="size-4" aria-hidden="true" />}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium text-foreground">云同步</p>
                <span className="shrink-0 text-xs font-medium text-muted-foreground">{syncPresentation.label}</span>
              </div>
              <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{syncPresentation.detail}</p>
            </div>
          </div>

          {trackerSyncStatus.phase === 'needs_choice' && trackerSyncStatus.conflict && trackerSyncStatus.resolveConflict && (
            <div className="mt-2 grid grid-cols-2 gap-2 border-t border-border/70 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => void trackerSyncStatus.resolveConflict?.('remote')}>
                使用云端日期
              </Button>
              <Button type="button" size="sm" onClick={() => void trackerSyncStatus.resolveConflict?.('local')}>
                保留本机日期
              </Button>
            </div>
          )}
        </div>
      </section>

      <WorkspaceSettingsCard />

      <div className="grid gap-4 lg:grid-cols-2 md:gap-5">
        <Card>
          <CardHeader className="border-b border-border/80">
            <SectionHeader
              eyebrow="Exam"
              title="考试目标"
              description="设置目标考试日期。"
              action={(
                <span aria-hidden="true" className="grid size-9 place-items-center rounded-xl bg-primary/10 text-primary">
                  <Target className="size-4.5" />
                </span>
              )}
            />
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="exam-date">{workspaceConfig.primaryGoalTitle}日期</Label>
              <div className="grid gap-2 sm:grid-cols-[minmax(0,13rem)_1fr] sm:items-center">
                <Input
                  id="exam-date"
                  type="date"
                  value={examDate || ''}
                  onChange={(event) => {
                    const value = event.target.value
                    if (value) setExamDate(value)
                    else clearExamDate()
                  }}
                  className="h-10 min-w-0"
                />
                <div
                  role="status"
                  className={cn(
                    'flex min-h-10 items-center rounded-lg px-3 text-sm',
                    daysUntilExam === null ? 'bg-muted/50 text-muted-foreground' : 'bg-primary/10 font-semibold text-primary',
                  )}
                >
                  {daysUntilExam === null ? '设置后可在主页个性化中显示' : `距离${workspaceConfig.primaryGoalTitle} ${daysUntilExam} 天`}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-background/70 px-3 py-2.5">
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">目标名称与附加节点</p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {workspaceConfig.milestones.length > 0
                    ? `已添加 ${workspaceConfig.milestones.length} / ${MAX_COUNTDOWN_MILESTONES} 个附加倒计时`
                    : `当前主目标：${workspaceConfig.primaryGoalTitle}（可再加 ${MAX_COUNTDOWN_MILESTONES} 个节点）`}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0"
                onClick={() => setExamGoalsDialogOpen(true)}
              >
                管理目标
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="border-b border-border/80">
            <SectionHeader
              eyebrow="Appearance"
              title="显示方式"
              description="选择舒适的阅读主题。"
              action={(
                <span aria-hidden="true" className="grid size-9 place-items-center rounded-xl bg-warning-surface text-warning">
                  <Palette className="size-4.5" />
                </span>
              )}
            />
          </CardHeader>
          <CardContent>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium text-foreground">主题</legend>
              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="显示主题">
                {THEME_OPTIONS.map((option) => {
                  const Icon = option.icon
                  return (
                    <label key={option.value} className="min-w-0 cursor-pointer">
                      <input
                        type="radio"
                        name="settings-theme"
                        value={option.value}
                        checked={theme === option.value}
                        onChange={() => setTheme(option.value)}
                        className="peer sr-only"
                      />
                      <span className="flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 rounded-xl border border-border bg-background px-2 py-2.5 text-center text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground peer-checked:border-primary/40 peer-checked:bg-primary/10 peer-checked:text-primary peer-focus-visible:border-ring peer-focus-visible:ring-3 peer-focus-visible:ring-ring/40">
                        <Icon className="size-4.5" aria-hidden="true" />
                        <span className="text-xs font-semibold leading-4 sm:text-sm">{option.label}</span>
                      </span>
                    </label>
                  )
                })}
              </div>
            </fieldset>
          </CardContent>
        </Card>
      </div>

      <Card id="homepage-personalization">
        <CardContent>
          <button
            type="button"
            onClick={() => setHomepagePersonalizationOpen(true)}
            className="flex min-h-[4.75rem] w-full items-center gap-3 rounded-xl border border-border/80 bg-background/70 px-3.5 py-3 text-left outline-none transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/40"
            aria-haspopup="dialog"
          >
            <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <Palette className="size-4.5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold leading-5 text-foreground">主页个性化</span>
              <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                已启用 {visibleDashboardCardCount} / 8 张功能卡片 · 管理显示和顺序
              </span>
            </span>
            <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b border-border/80">
          <SectionHeader
            eyebrow="AI"
            title="AI 数据权限"
            description="模型由 Lexi 服务维护，你只决定可选数据是否参与分析。"
            action={(
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setAiHelpDialogOpen(true)}
                aria-label="了解 AI 数据权限"
                title="了解 AI 数据权限"
                className="text-muted-foreground"
              >
                <CircleHelp aria-hidden="true" />
              </Button>
            )}
          />
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-3 rounded-xl border border-primary/15 bg-primary/[0.035] p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                <Sparkles className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="font-medium leading-5 text-foreground">Lexi AI</p>
                <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{aiStatus}</p>
              </div>
            </div>
            {authStatus !== 'signed-in' || managedAiDataBinding.status !== 'bound' ? (
              <Button
                type="button"
                variant="outline"
                onClick={(event) => openAccountDialog(event.currentTarget)}
                className="min-h-10 w-full shrink-0 sm:w-auto"
              >
                {authStatus === 'signed-out' ? '登录账号' : '处理账号状态'}
              </Button>
            ) : null}
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-foreground">默认分析范围</legend>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="AI 默认分析范围">
              {([7, 30, 90] as AIContextRangeDays[]).map((days) => (
                <label key={days} className="cursor-pointer">
                  <input
                    type="radio"
                    name="ai-context-range"
                    value={days}
                    checked={aiDefaultRangeDays === days}
                    onChange={() => setAiDefaultRangeDays(days)}
                    className="peer sr-only"
                  />
                  <span className="flex min-h-10 items-center justify-center rounded-lg border border-border bg-background px-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/60 peer-checked:border-primary/40 peer-checked:bg-primary/10 peer-checked:text-primary peer-focus-visible:ring-3 peer-focus-visible:ring-ring/40">
                    近 {days} 天
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="space-y-2">
            <SettingRow
              icon={<CalendarDays />}
              title="日记摘要"
              description="允许 AI 参考最多 5 条近期摘要"
              control={(
                <Switch
                  checked={includeDiaryExcerpts}
                  onCheckedChange={setIncludeDiaryExcerpts}
                  aria-label="允许 AI 读取日记摘要"
                />
              )}
            />
            <SettingRow
              icon={<Sparkles />}
              title="历史 AI 结果"
              description="允许把近期报告作为辅助参考"
              control={(
                <Switch
                  checked={includePriorAIArtifacts}
                  onCheckedChange={setIncludePriorAIArtifacts}
                  aria-label="允许 AI 参考历史 AI 结果"
                />
              )}
            />
          </div>
        </CardContent>
      </Card>

      <NotificationsSettingsCard />

      <Card>
        <CardContent>
          <section className="flex flex-col gap-3 rounded-xl border border-border/80 bg-background/70 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                <MessageCircleMore className="size-4.5" />
              </span>
              <div className="min-w-0">
                <h2 className="font-semibold leading-5 text-foreground">帮助与反馈</h2>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">提交 Lexi Tracker 使用问题，并持续查看管理员回复。</p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => setFeedbackDialogOpen(true)}
              className="min-h-10 w-full shrink-0 sm:w-auto"
            >
              <MessageCircleMore aria-hidden="true" />
              问题反馈
            </Button>
          </section>
          <section className="mt-3 flex flex-col gap-3 rounded-xl border border-border/80 bg-background/70 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                <Sparkles className="size-4.5" />
              </span>
              <div className="min-w-0">
                <h2 className="font-semibold leading-5 text-foreground">新用户功能引导</h2>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">随时重新查看核心模块位置与 AI 功能入口介绍。</p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={openOnboardingReplay}
              className="min-h-10 w-full shrink-0 sm:w-auto"
            >
              <RotateCcw aria-hidden="true" />
              重新查看引导
            </Button>
          </section>
          <PwaSettingsSection />
        </CardContent>
      </Card>

      <Dialog open={examGoalsDialogOpen} onOpenChange={setExamGoalsDialogOpen}>
        <DialogContent className="flex max-h-[min(90dvh,46rem)] max-w-[calc(100vw-1.5rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(92vw,36rem)]">
          <DialogHeader className="shrink-0 border-b border-border py-4 pl-4 pr-12 sm:pl-5 sm:pr-12">
            <DialogTitle>管理考试目标与倒计时</DialogTitle>
            <DialogDescription>
              自定义主目标名称，并添加最多 {MAX_COUNTDOWN_MILESTONES} 个附加倒计时节点（如六级、期末考、复试）。
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
            <div className="space-y-2">
              <Label htmlFor="primary-goal-title">主目标名称</Label>
              <Input
                id="primary-goal-title"
                value={workspaceConfig.primaryGoalTitle}
                maxLength={24}
                onChange={(event) => setPrimaryGoalTitle(event.target.value)}
                placeholder="例如：考研初试、雅思考试"
                className="h-10"
              />
            </div>

            <div className="space-y-2.5 border-t border-border/70 pt-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium text-foreground">附加倒计时节点</p>
                <span className="text-xs text-muted-foreground">
                  {workspaceConfig.milestones.length} / {MAX_COUNTDOWN_MILESTONES}
                </span>
              </div>

              {workspaceConfig.milestones.length > 0 && (
                <ul className="space-y-1.5" aria-label="已添加的倒计时节点">
                  {workspaceConfig.milestones.map((milestone) => {
                    const diff = differenceInCalendarDays(parseLocalDate(milestone.date), new Date())
                    const badgeText = diff === 0 ? '今天' : diff > 0 ? `${diff} 天后` : `已过 ${Math.abs(diff)} 天`
                    return (
                      <li
                        key={milestone.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-background/70 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <span className="font-medium text-foreground">{milestone.title}</span>
                          <span className="ml-2 tabular-nums text-muted-foreground">{milestone.date}</span>
                        </div>
                        <span className="shrink-0 font-semibold tabular-nums text-primary">{badgeText}</span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => removeCountdownMilestone(milestone.id)}
                          aria-label={`删除节点 ${milestone.title}`}
                          className="size-7 text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </Button>
                      </li>
                    )
                  })}
                </ul>
              )}

              <div className="grid gap-2 sm:grid-cols-[1fr_10.5rem_auto]">
                <Input
                  aria-label="新倒计时节点名称"
                  value={milestoneTitleDraft}
                  maxLength={24}
                  disabled={workspaceConfig.milestones.length >= MAX_COUNTDOWN_MILESTONES}
                  onChange={(event) => setMilestoneTitleDraft(event.target.value)}
                  placeholder="节点名，如：六级 / 期末考"
                  className="h-9"
                />
                <Input
                  aria-label="新倒计时节点日期"
                  type="date"
                  value={milestoneDateDraft}
                  disabled={workspaceConfig.milestones.length >= MAX_COUNTDOWN_MILESTONES}
                  onChange={(event) => setMilestoneDateDraft(event.target.value)}
                  className="h-9 min-w-0"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9"
                  disabled={
                    workspaceConfig.milestones.length >= MAX_COUNTDOWN_MILESTONES
                    || !milestoneTitleDraft.trim()
                    || !milestoneDateDraft
                  }
                  onClick={() => {
                    addCountdownMilestone({
                      title: milestoneTitleDraft,
                      date: milestoneDateDraft,
                    })
                    setMilestoneTitleDraft('')
                    setMilestoneDateDraft('')
                  }}
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                  添加
                </Button>
              </div>
              {workspaceConfig.milestones.length >= MAX_COUNTDOWN_MILESTONES && (
                <p className="text-[11px] text-muted-foreground">已达到附加节点上限（4 个），删除后可继续添加。</p>
              )}
            </div>
          </div>

          <DialogFooter className="mx-0 mb-0 shrink-0 border-t border-border px-4 py-3 sm:px-5">
            <Button type="button" onClick={() => setExamGoalsDialogOpen(false)}>
              完成
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <FeedbackDialog
        open={feedbackDialogOpen}
        onOpenChange={setFeedbackDialogOpen}
        page="/settings"
        theme={theme}
        onRequestLogin={() => {
          setFeedbackDialogOpen(false)
          window.requestAnimationFrame(() => openAccountDialog())
        }}
      />

      <Dialog open={homepagePersonalizationOpen} onOpenChange={setHomepagePersonalizationOpen}>
        <DialogContent className="flex max-h-[min(90dvh,48rem)] max-w-[calc(100vw-1.5rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(92vw,38rem)]">
          <DialogHeader className="shrink-0 border-b border-border py-4 pl-4 pr-12 sm:pl-5 sm:pr-12">
            <DialogTitle>主页个性化</DialogTitle>
            <DialogDescription>主标题和数据概览固定显示；调整其他功能卡片的显示和排列顺序。</DialogDescription>
          </DialogHeader>

          <div className="min-h-0 space-y-3 overflow-y-auto px-3.5 py-4 sm:px-5">
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-primary/15 bg-primary/[0.035] p-2.5" aria-label="主页固定卡片">
              {['主标题', '数据概览'].map((label, index) => (
                <div key={label} className="flex min-h-10 items-center gap-2 rounded-lg bg-background/80 px-2.5 text-sm font-medium text-foreground sm:px-3">
                  <span className="grid size-5 shrink-0 place-items-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">{index + 1}</span>
                  <span className="truncate">{label}</span>
                  <span className="ml-auto text-[11px] text-muted-foreground">固定</span>
                </div>
              ))}
            </div>

            <ol className="space-y-2" aria-label="可排序的主页卡片">
              {normalizeDashboardCardOrder(dashboardCardOrder).map((cardId, index, order) => {
                const option = DASHBOARD_CARD_OPTIONS[cardId]
                const visible = dashboardCardVisibility[cardId]
                const unavailable = cardId === 'exam-countdown' && !examDate && workspaceConfig.milestones.length === 0
                return (
                  <li
                    key={cardId}
                    className={cn(
                      'grid min-h-[4.5rem] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-xl border px-2.5 py-2.5 transition-colors sm:gap-3 sm:px-3',
                      visible ? 'border-border/80 bg-background/70' : 'border-border/60 bg-muted/30',
                    )}
                  >
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary [&>svg]:size-4" aria-hidden="true">
                      {option.icon}
                    </span>
                    <div className="min-w-0">
                      <div className="flex min-w-0 items-center gap-2">
                        <p className="truncate font-medium leading-5 text-foreground">{option.title}</p>
                        <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">{index + 1}</span>
                      </div>
                      <p className="mt-0.5 hidden truncate text-xs leading-5 text-muted-foreground min-[430px]:block">
                        {unavailable ? '请先在考试目标中设置日期' : option.description}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => moveDashboardCard(cardId, 'up')}
                        disabled={index === 0}
                        aria-label={`上移${option.title}`}
                        title="上移"
                      >
                        <ArrowUp aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => moveDashboardCard(cardId, 'down')}
                        disabled={index === order.length - 1}
                        aria-label={`下移${option.title}`}
                        title="下移"
                      >
                        <ArrowDown aria-hidden="true" />
                      </Button>
                      <Switch
                        checked={visible}
                        onCheckedChange={(checked) => setDashboardCardVisibility(cardId, checked)}
                        aria-label={`在主页显示${option.title}`}
                      />
                    </div>
                  </li>
                )
              })}
            </ol>
          </div>

          <DialogFooter className="mx-0 mb-0 shrink-0 border-t border-border px-4 py-3 sm:px-5">
            <Button type="button" variant="ghost" onClick={resetDashboardCards} className="w-full sm:w-auto">
              <RotateCcw aria-hidden="true" />
              恢复默认
            </Button>
            <Button type="button" onClick={() => setHomepagePersonalizationOpen(false)} className="w-full sm:w-auto">
              完成
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={aiHelpDialogOpen} onOpenChange={setAiHelpDialogOpen}>
        <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 pr-8">
              <CircleHelp className="size-5 shrink-0 text-primary" aria-hidden="true" />
              AI 如何使用数据？
            </DialogTitle>
            <DialogDescription>每次分析才生成当前所需的学习快照。</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm leading-6 text-muted-foreground">
            <p>默认只发送学习次数、时长、完成度和分数等结构化信息，不发送自由备注。</p>
            <p>日记摘要和历史报告仅在你开启对应开关后参与分析。</p>
            <p>模型、服务商和密钥均由 Lexi 服务端与管理员维护，不保存在浏览器。</p>
          </div>
          <DialogFooter>
            <Button type="button" onClick={() => setAiHelpDialogOpen(false)} className="min-h-10 w-full sm:w-auto">
              知道了
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function NativeAppUpdateSection() {
  const [updateState, setUpdateState] = useState<NativeUpdateState>(() => getNativeUpdateState())
  const [checkMessage, setCheckMessage] = useState('')
  const [checking, setChecking] = useState(false)

  useEffect(() => subscribeNativeUpdateState(() => setUpdateState(getNativeUpdateState())), [])

  const handleCheckNativeUpdate = async () => {
    setChecking(true)
    setCheckMessage('')
    try {
      const result = await checkForNativeUpdate({ force: true })
      if (result === 'available') setCheckMessage('发现新版本，已弹出更新窗口。')
      else if (result === 'up-to-date') setCheckMessage('当前已是最新版本。')
      else setCheckMessage('暂时无法连接更新服务器，请稍后再试。')
    } finally {
      setChecking(false)
    }
  }

  return (
    <section className="mt-3 flex flex-col gap-3 rounded-xl border border-border/80 bg-background/70 p-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          <Download className="size-4.5" />
        </span>
        <div className="min-w-0">
          <h2 className="font-semibold leading-5 text-foreground">应用版本与更新</h2>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            当前正在 Lexi Tracker Android 客户端中运行
            {updateState.currentVersion ? `（v${updateState.currentVersion.versionName}）` : ''}
            。可随时检查并在线升级到最新版本。
          </p>
          {checkMessage ? (
            <p className="mt-1 text-xs text-primary" role="status">{checkMessage}</p>
          ) : null}
        </div>
      </div>
      <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
        <Button
          type="button"
          variant={updateState.latest ? 'default' : 'outline'}
          disabled={checking || updateState.status === 'downloading'}
          onClick={() => {
            void handleCheckNativeUpdate()
          }}
          className="min-h-10 w-full sm:w-auto"
        >
          <RefreshCw className={cn((checking || updateState.status === 'checking') && 'animate-spin')} aria-hidden="true" />
          {updateState.latest ? '查看新版本' : '检查更新'}
        </Button>
      </div>
    </section>
  )
}

function PwaSettingsSection() {
  if (isNativeApp()) return <NativeAppUpdateSection />
  return <WebPwaSettingsSection />
}

function WebPwaSettingsSection() {
  const { isStandalone, installMode, updateAvailable } = useTrackerPwaRuntime()
  const [checkMessage, setCheckMessage] = useState('')
  const [checking, setChecking] = useState(false)

  const handleCheckUpdate = async () => {
    setChecking(true)
    setCheckMessage('')
    try {
      const result = await checkForTrackerPwaUpdate({ force: true })
      if (result === 'updated') setCheckMessage('发现新版本，已弹出刷新提示。')
      else if (result === 'up-to-date') setCheckMessage('当前已是最新版本。')
      else setCheckMessage('当前环境暂不支持离线更新检查。')
    } finally {
      setChecking(false)
    }
  }

  return (
    <section className="mt-3 flex flex-col gap-3 rounded-xl border border-border/80 bg-background/70 p-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          <Download className="size-4.5" />
        </span>
        <div className="min-w-0">
          <h2 className="font-semibold leading-5 text-foreground">应用安装与更新</h2>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            {isStandalone
              ? '当前正在独立应用窗口中运行，支持离线打开与记录。'
              : installMode === 'ios'
                ? '轻点浏览器底部分享按钮，选择「添加到主屏幕」即可安装。'
                : '可添加至主屏幕获得全屏离线体验，或手动检查离线版本更新。'}
          </p>
          {checkMessage ? (
            <p className="mt-1 text-xs text-primary" role="status">{checkMessage}</p>
          ) : null}
        </div>
      </div>
      <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
        {installMode === 'prompt' ? (
          <Button
            type="button"
            variant="default"
            onClick={() => {
              void triggerTrackerPwaInstall()
            }}
            className="min-h-10 w-full sm:w-auto"
          >
            <Download aria-hidden="true" />
            安装到桌面
          </Button>
        ) : null}
        {updateAvailable ? (
          <Button
            type="button"
            variant="default"
            onClick={() => {
              applyTrackerPwaUpdate()
            }}
            className="min-h-10 w-full sm:w-auto"
          >
            <RefreshCw aria-hidden="true" />
            立即刷新
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            disabled={checking}
            onClick={() => {
              void handleCheckUpdate()
            }}
            className="min-h-10 w-full sm:w-auto"
          >
            <RefreshCw className={cn(checking && 'animate-spin')} aria-hidden="true" />
            检查更新
          </Button>
        )}
      </div>
    </section>
  )
}

function SettingsIcon() {
  return <ShieldCheck />
}
