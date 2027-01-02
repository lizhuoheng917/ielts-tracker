import { Bell, Clock3, Download, Megaphone, MoonStar, ShieldAlert, ShieldCheck, Smartphone } from 'lucide-react'

import { useAuth } from '@/auth/authContext'
import { useNotifications } from './notificationsContext'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { SectionHeader } from '@/components/ui/section-header'
import { Switch } from '@/components/ui/switch'
import { isNativeApp } from '@/lib/nativeRuntime'
import { openNativeNotificationSettings } from '@/lib/nativeNotifications'
import { cn } from '@/lib/utils'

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
    syncStatus,
    updatePreferences,
    requestPermission,
    openInbox,
  } = useNotifications()

  const toggleWeekday = (day: number) => {
    const exists = prefs.dailyStudyWeekdays.includes(day)
    if (exists && prefs.dailyStudyWeekdays.length === 1) return
    const next = exists
      ? prefs.dailyStudyWeekdays.filter((item) => item !== day)
      : [...prefs.dailyStudyWeekdays, day].sort((a, b) => a - b)
    void updatePreferences({ dailyStudyWeekdays: next })
  }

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
    <Card>
      <CardHeader className="border-b border-border/80">
        <SectionHeader
          eyebrow="提醒"
          title="信息提醒与通知"
          description="管理每日备考提醒、断签保护、勿扰时段与应用更新通知。"
          action={(
            <Button type="button" variant="outline" size="sm" onClick={openInbox}>
              <Bell className="size-3.5" aria-hidden="true" />
              收件箱
            </Button>
          )}
        />
      </CardHeader>
      <CardContent className="space-y-4">
        {native ? (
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
        ) : (
          <div className="rounded-xl border border-border/80 bg-muted/35 px-3.5 py-2.5 text-xs leading-5 text-muted-foreground">
            网页端可配置云端提醒偏好并查看通知收件箱；系统级定时弹窗提醒将在 Android 客户端自动生效。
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
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="notif-daily-time" className="text-xs font-medium text-muted-foreground">
                    提醒时间
                  </label>
                  <Input
                    id="notif-daily-time"
                    type="time"
                    value={prefs.dailyStudyTime}
                    onChange={(event) => {
                      if (event.target.value) void updatePreferences({ dailyStudyTime: event.target.value })
                    }}
                    className="h-9 w-32 text-sm"
                  />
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
                  className="h-9 w-32 text-sm"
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
                <div className="space-y-1">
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
                    className="h-9 text-sm"
                  />
                </div>
                <div className="space-y-1">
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
                    className="h-9 text-sm"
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
      </CardContent>
    </Card>
  )
}
