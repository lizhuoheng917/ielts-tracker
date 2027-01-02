import { useState } from 'react'
import {
  ArrowRight,
  Bell,
  Clock3,
  Download,
  Megaphone,
  MoonStar,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  XIcon,
} from 'lucide-react'

import { useAuth } from '@/auth/authContext'
import { useNotifications } from './notificationsContext'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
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
import { Switch } from '@/components/ui/switch'
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  openNativeExactAlarmSettings,
  openNativeNotificationSettings,
  requestNativeBatteryOptimizationExemption,
} from '@/lib/nativeNotifications'
import { isNativeApp } from '@/lib/nativeRuntime'
import { showWebNotification } from '@/lib/webNotifications'
import { cn } from '@/lib/utils'

const DAILY_TIME_PRESETS = ['08:00', '12:30', '20:00', '21:30'] as const

const WEEKDAYS = [
  { value: 1, label: '一' },
  { value: 2, label: '二' },
  { value: 3, label: '三' },
  { value: 4, label: '四' },
  { value: 5, label: '五' },
  { value: 6, label: '六' },
  { value: 7, label: '日' },
] as const

export function NotificationsSettingsCard() {
  const native = isNativeApp()
  const { status: authStatus } = useAuth()
  const {
    prefs,
    permission,
    webSupport,
    unreadCount,
    syncStatus,
    updatePreferences,
    requestPermission,
    requestWebPermission,
    refreshPermission,
    openInbox,
  } = useNotifications()

  const [dialogOpen, setDialogOpen] = useState(false)
  const [webFeedback, setWebFeedback] = useState<string | null>(null)

  const toggleWeekday = (day: number) => {
    const exists = prefs.dailyStudyWeekdays.includes(day)
    if (exists && prefs.dailyStudyWeekdays.length === 1) return
    const next = exists
      ? prefs.dailyStudyWeekdays.filter((item) => item !== day)
      : [...prefs.dailyStudyWeekdays, day].sort((a, b) => a - b)
    void updatePreferences({ dailyStudyWeekdays: next })
  }

  const handleEnableWebNotifications = async () => {
    setWebFeedback(null)
    const next = await requestWebPermission()
    if (next.permission === 'granted') {
      const posted = await showWebNotification({
        title: 'Lexi Tracker 通知已开启',
        body: `将在每日 ${prefs.dailyStudyTime} 提醒你备考进度与重要公告。`,
        tag: 'lexi-tracker-web-test',
        route: 'home',
      })
      setWebFeedback(posted ? '已开启系统通知并发送测试提醒。' : '系统通知权限已开启。')
    } else if (next.permission === 'denied') {
      setWebFeedback('通知权限已被拦截，请在 iOS 设置或浏览器站点权限中开启。')
    }
  }

  const handleResetDefaults = () => {
    void updatePreferences({
      ...DEFAULT_NOTIFICATION_PREFERENCES,
      timezone: prefs.timezone,
    })
  }

  const summaryText = (() => {
    if (!prefs.masterEnabled) return '已关闭全部提醒'
    const base = prefs.dailyStudyEnabled
      ? `每日 ${prefs.dailyStudyTime} 提醒`
      : '已开启通知'
    const statusHint = native
      ? (permission?.granted ? '系统通知已开启' : '未开启系统权限')
      : webSupport.requiresInstall
        ? '添加到主屏幕可开提醒'
        : webSupport.supported
          ? (webSupport.permission === 'granted'
            ? '系统通知已开启'
            : webSupport.permission === 'denied'
              ? '通知权限已被拦截'
              : '未开启系统通知')
          : '偏好已同步'
    const unreadHint = unreadCount > 0 ? ` · ${unreadCount} 条未读` : ''
    return `${base} · ${statusHint}${unreadHint}`
  })()

  const syncHint = authStatus !== 'signed-in'
    ? '当前仅保存在本机，登录后自动同步至云端。'
    : syncStatus === 'saving'
      ? '正在同步偏好至云端…'
      : syncStatus === 'saved'
        ? '已同步至云端，多端保持一致。'
        : syncStatus === 'error'
          ? '云端同步暂未成功，已保存在本机。'
          : '修改后将自动保存并同步。'

  return (
    <>
      <Card id="notifications-settings">
        <CardContent>
          <button
            type="button"
            onClick={() => {
              setWebFeedback(null)
              setDialogOpen(true)
            }}
            className="flex min-h-[4.75rem] w-full items-center gap-3 rounded-xl border border-border/80 bg-background/70 px-3.5 py-3 text-left outline-none transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/40"
            aria-haspopup="dialog"
          >
            <span
              aria-hidden="true"
              className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"
            >
              <Bell className="size-4.5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold leading-5 text-foreground">信息提醒与通知</span>
              <span className="mt-1 block truncate text-xs leading-5 text-muted-foreground">
                {summaryText}
              </span>
            </span>
            <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </button>
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent
          showCloseButton={false}
          className="flex max-h-[min(90dvh,50rem)] max-w-[calc(100vw-1.5rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(92vw,38rem)]"
        >
          <DialogHeader className="shrink-0 border-b border-border px-4 py-4 sm:px-5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <DialogTitle>信息提醒与通知</DialogTitle>
                <DialogDescription className="mt-1">
                  管理每日备考提醒、断签保护、勿扰时段与更新通知。
                </DialogDescription>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="shrink-0"
                  onClick={() => {
                    setDialogOpen(false)
                    openInbox()
                  }}
                >
                  <Bell className="size-3.5" aria-hidden="true" />
                  收件箱{unreadCount > 0 ? ` (${unreadCount})` : ''}
                </Button>
                <DialogClose
                  render={
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="size-9 sm:size-8"
                    />
                  }
                >
                  <XIcon />
                  <span className="sr-only">关闭</span>
                </DialogClose>
              </div>
            </div>
          </DialogHeader>

          <div className="min-h-0 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
            {native ? (
              <div className="space-y-2.5">
                <div
                  className={cn(
                    'flex flex-col gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:justify-between',
                    permission?.granted
                      ? 'border-emerald-500/25 bg-emerald-500/[0.04]'
                      : 'border-amber-500/30 bg-amber-500/[0.05]',
                  )}
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      aria-hidden="true"
                      className={cn(
                        'grid size-9 shrink-0 place-items-center rounded-xl',
                        permission?.granted
                          ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-500/12 text-amber-700 dark:text-amber-300',
                      )}
                    >
                      {permission?.granted ? <ShieldCheck className="size-4.5" /> : <ShieldAlert className="size-4.5" />}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">
                        {permission?.granted
                          ? '系统通知权限已开启'
                          : permission?.channelsBlocked
                            ? '提醒渠道被系统静音或关闭'
                            : '尚未开启系统通知权限'}
                      </p>
                      <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                        {permission?.granted
                          ? '应用已在后台每 15 分钟检查新公告与版本更新。'
                          : '开启后可准时接收每日备考提醒、断签保护与版本更新通知。'}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {!permission?.granted && permission?.canRequest ? (
                      <Button type="button" size="sm" onClick={() => { void requestPermission() }}>
                        开启权限
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => { void openNativeNotificationSettings() }}
                    >
                      <Smartphone className="size-3.5" aria-hidden="true" />
                      系统设置
                    </Button>
                  </div>
                </div>

                <div className="divide-y divide-border/70 rounded-xl border border-border/80 bg-background/70">
                  <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">后台运行保护</p>
                      <p className="text-xs text-muted-foreground">
                        {permission?.ignoringBatteryOptimizations
                          ? '已忽略电池优化，切后台不易中断'
                          : '建议开启，避免息屏杀后台或延迟提醒'}
                      </p>
                    </div>
                    {permission?.ignoringBatteryOptimizations ? (
                      <span className="shrink-0 rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                        已开启
                      </span>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="shrink-0"
                        onClick={() => {
                          void requestNativeBatteryOptimizationExemption().then(() => {
                            void refreshPermission()
                          })
                        }}
                      >
                        去开启
                      </Button>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">准时闹钟提醒</p>
                      <p className="text-xs text-muted-foreground">
                        {permission?.canScheduleExactAlarms
                          ? '已开启精确闹钟，提醒将准点到达'
                          : '当前为标准模式，省电时可能延迟数分钟'}
                      </p>
                    </div>
                    {permission?.canScheduleExactAlarms ? (
                      <span className="shrink-0 rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                        已开启
                      </span>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="shrink-0"
                        onClick={() => {
                          void openNativeExactAlarmSettings().then(() => {
                            void refreshPermission()
                          })
                        }}
                      >
                        去设置
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div
                className={cn(
                  'flex flex-col gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:justify-between',
                  webSupport.supported && webSupport.permission === 'granted'
                    ? 'border-emerald-500/25 bg-emerald-500/[0.04]'
                    : webSupport.requiresInstall || (webSupport.supported && webSupport.permission !== 'granted')
                      ? 'border-amber-500/30 bg-amber-500/[0.05]'
                      : 'border-border/80 bg-muted/35',
                )}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    aria-hidden="true"
                    className={cn(
                      'grid size-9 shrink-0 place-items-center rounded-xl',
                      webSupport.supported && webSupport.permission === 'granted'
                        ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                        : webSupport.requiresInstall || (webSupport.supported && webSupport.permission !== 'granted')
                          ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                          : 'bg-muted text-muted-foreground',
                    )}
                  >
                    {webSupport.supported && webSupport.permission === 'granted'
                      ? <ShieldCheck className="size-4.5" />
                      : <ShieldAlert className="size-4.5" />}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">
                      {webSupport.requiresInstall
                        ? '添加到主屏幕后可开启系统提醒'
                        : webSupport.supported && webSupport.permission === 'granted'
                          ? '系统通知已开启'
                          : webSupport.supported && webSupport.permission === 'default'
                            ? '尚未开启系统通知'
                            : webSupport.supported && webSupport.permission === 'denied'
                              ? '系统通知权限已被拦截'
                              : '当前浏览器暂不支持系统通知'}
                    </p>
                    <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                      {webFeedback || (webSupport.requiresInstall
                        ? '轻点 Safari 底部分享按钮 →「添加到主屏幕」，即可在 iOS 主屏 PWA 中开启系统级通知提醒。'
                        : webSupport.supported && webSupport.permission === 'granted'
                          ? '新公告与后台 AI 生成完成提醒将通过系统通知推送，偏好设置自动同步至全部设备。'
                          : webSupport.supported && webSupport.permission === 'default'
                            ? '检测到当前设备支持系统通知，点击「一键开启」授权并发送测试提醒。'
                            : webSupport.supported && webSupport.permission === 'denied'
                              ? '请在 iOS「设置 → 通知」或浏览器站点权限中重新允许 Lexi Tracker 发送通知。'
                              : '偏好设置仍会自动同步至其他支持通知的设备。')}
                    </p>
                  </div>
                </div>
                {webSupport.supported && webSupport.permission === 'default' ? (
                  <Button
                    type="button"
                    size="sm"
                    className="shrink-0"
                    onClick={() => { void handleEnableWebNotifications() }}
                  >
                    一键开启
                  </Button>
                ) : null}
              </div>
            )}

            <div className="flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-background/70 px-3.5 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                  <Bell className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">通知总开关</p>
                  <p className="text-xs text-muted-foreground">{syncHint}</p>
                </div>
              </div>
              <Switch
                checked={prefs.masterEnabled}
                onCheckedChange={(checked) => { void updatePreferences({ masterEnabled: checked }) }}
                aria-label="通知总开关"
              />
            </div>

            <div className={cn('space-y-3', !prefs.masterEnabled && 'pointer-events-none opacity-55')}>
              <div className="space-y-3 rounded-xl border border-border/80 bg-background/70 p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                      <Clock3 className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">每日备考提醒</p>
                      <p className="text-xs text-muted-foreground">按设定时间提醒今日计划与练习</p>
                    </div>
                  </div>
                  <Switch
                    checked={prefs.dailyStudyEnabled}
                    onCheckedChange={(checked) => { void updatePreferences({ dailyStudyEnabled: checked }) }}
                    aria-label="每日备考提醒"
                  />
                </div>

                {prefs.dailyStudyEnabled ? (
                  <div className="space-y-3 border-t border-border/70 pt-3">
                    <div className="space-y-2">
                      <span className="text-xs font-medium text-muted-foreground">提醒时间</span>
                      <div className="grid grid-cols-4 gap-1.5">
                        {DAILY_TIME_PRESETS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => { void updatePreferences({ dailyStudyTime: preset }) }}
                            aria-pressed={prefs.dailyStudyTime === preset}
                            className={cn(
                              'h-8 rounded-lg border text-xs font-medium tabular-nums transition-colors',
                              prefs.dailyStudyTime === preset
                                ? 'border-primary/40 bg-primary/12 text-primary'
                                : 'border-border bg-background text-muted-foreground hover:bg-muted/60',
                            )}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <label htmlFor="notif-daily-time" className="text-xs text-muted-foreground">
                          自定义时间
                        </label>
                        <Input
                          id="notif-daily-time"
                          type="time"
                          value={prefs.dailyStudyTime}
                          onChange={(event) => {
                            if (event.target.value) void updatePreferences({ dailyStudyTime: event.target.value })
                          }}
                          className="h-9 w-32 shrink-0 text-base sm:text-sm"
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <span className="text-xs font-medium text-muted-foreground">重复日期</span>
                      <div className="grid grid-cols-7 gap-1.5">
                        {WEEKDAYS.map((day) => {
                          const active = prefs.dailyStudyWeekdays.includes(day.value)
                          return (
                            <button
                              key={day.value}
                              type="button"
                              onClick={() => toggleWeekday(day.value)}
                              aria-pressed={active}
                              className={cn(
                                'h-9 rounded-lg border text-xs font-medium transition-colors',
                                active
                                  ? 'border-primary/40 bg-primary/12 text-primary'
                                  : 'border-border bg-background text-muted-foreground hover:bg-muted/60',
                              )}
                            >
                              {day.label}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs text-muted-foreground">今日已完成学习时自动跳过提醒</span>
                      <Switch
                        checked={prefs.skipWhenCompleted}
                        onCheckedChange={(checked) => { void updatePreferences({ skipWhenCompleted: checked }) }}
                        aria-label="今日已完成学习时自动跳过提醒"
                      />
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="space-y-3 rounded-xl border border-border/80 bg-background/70 p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">断签保护提醒</p>
                    <p className="text-xs text-muted-foreground">晚间未打卡时温和提醒，保住连续学习天数</p>
                  </div>
                  <Switch
                    checked={prefs.streakGuardEnabled}
                    onCheckedChange={(checked) => { void updatePreferences({ streakGuardEnabled: checked }) }}
                    aria-label="断签保护提醒"
                  />
                </div>
                {prefs.streakGuardEnabled ? (
                  <div className="flex items-center justify-between gap-3 border-t border-border/70 pt-3">
                    <label htmlFor="notif-streak-time" className="text-xs font-medium text-muted-foreground">
                      提醒时间
                    </label>
                    <Input
                      id="notif-streak-time"
                      type="time"
                      value={prefs.streakGuardTime}
                      onChange={(event) => {
                        if (event.target.value) void updatePreferences({ streakGuardTime: event.target.value })
                      }}
                      className="h-9 w-32 shrink-0 text-base sm:text-sm"
                    />
                  </div>
                ) : null}
              </div>

              <div className="space-y-3 rounded-xl border border-border/80 bg-background/70 p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                      <MoonStar className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">勿扰时段</p>
                      <p className="text-xs text-muted-foreground">静默时段内不弹出普通提醒</p>
                    </div>
                  </div>
                  <Switch
                    checked={prefs.quietHoursEnabled}
                    onCheckedChange={(checked) => { void updatePreferences({ quietHoursEnabled: checked }) }}
                    aria-label="勿扰时段"
                  />
                </div>
                {prefs.quietHoursEnabled ? (
                  <div className="grid grid-cols-2 gap-3 border-t border-border/70 pt-3">
                    <div className="min-w-0 space-y-1">
                      <label htmlFor="notif-quiet-start" className="text-xs text-muted-foreground">
                        开始时间
                      </label>
                      <Input
                        id="notif-quiet-start"
                        type="time"
                        value={prefs.quietStartTime}
                        onChange={(event) => {
                          if (event.target.value) void updatePreferences({ quietStartTime: event.target.value })
                        }}
                        className="h-9 text-base sm:text-sm"
                      />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <label htmlFor="notif-quiet-end" className="text-xs text-muted-foreground">
                        结束时间
                      </label>
                      <Input
                        id="notif-quiet-end"
                        type="time"
                        value={prefs.quietEndTime}
                        onChange={(event) => {
                          if (event.target.value) void updatePreferences({ quietEndTime: event.target.value })
                        }}
                        className="h-9 text-base sm:text-sm"
                      />
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-background/70 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">隐私模式</p>
                    <p className="text-xs text-muted-foreground">锁屏与通知栏隐藏具体连胜与学习详情</p>
                  </div>
                  <Switch
                    checked={prefs.privacyHideDetails}
                    onCheckedChange={(checked) => { void updatePreferences({ privacyHideDetails: checked }) }}
                    aria-label="隐私模式"
                  />
                </div>
                <div className="flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-background/70 px-3.5 py-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Download className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">版本更新提醒</p>
                      <p className="text-xs text-muted-foreground">检测到新版 APK 时推送通知</p>
                    </div>
                  </div>
                  <Switch
                    checked={prefs.appUpdateEnabled}
                    onCheckedChange={(checked) => { void updatePreferences({ appUpdateEnabled: checked }) }}
                    aria-label="版本更新提醒"
                  />
                </div>
                <div className="flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-background/70 px-3.5 py-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Megaphone className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">官方公告与功能上新</p>
                      <p className="text-xs text-muted-foreground">接收产品更新与重要维护通知</p>
                    </div>
                  </div>
                  <Switch
                    checked={prefs.announcementsEnabled}
                    onCheckedChange={(checked) => { void updatePreferences({ announcementsEnabled: checked }) }}
                    aria-label="官方公告与功能上新"
                  />
                </div>
              </div>
            </div>
          </div>

          <DialogFooter className="mx-0 mb-0 shrink-0 flex-row items-center justify-between gap-2 border-t border-border px-4 py-3 sm:px-5">
            <Button type="button" variant="ghost" size="sm" onClick={handleResetDefaults}>
              <RotateCcw className="size-3.5" aria-hidden="true" />
              恢复默认
            </Button>
            <Button type="button" onClick={() => setDialogOpen(false)}>
              完成
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
