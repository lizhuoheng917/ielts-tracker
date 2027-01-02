import { Bell, CheckCheck, ExternalLink, LoaderCircle, RefreshCw, Settings2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

import { useAuth } from '@/auth/authContext'
import { useNotifications } from './notificationsContext'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import type { AppInboxNotificationCategory } from '@/lib/nativeNotifications'

const CATEGORY_LABELS: Record<AppInboxNotificationCategory, string> = {
  app_update: '版本更新',
  study_reminder: '学习提醒',
  wordbook_release: '内容上新',
  system_notice: '系统公告',
}

function formatTimestamp(raw: string): string {
  const time = Date.parse(raw)
  if (!Number.isFinite(time)) return ''
  const date = new Date(time)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hour = String(date.getHours()).padStart(2, '0')
  const minute = String(date.getMinutes()).padStart(2, '0')
  return `${month}-${day} ${hour}:${minute}`
}

export function NotificationsInboxDialog() {
  const navigate = useNavigate()
  const { status: authStatus } = useAuth()
  const {
    notifications,
    unreadCount,
    inboxOpen,
    loadingInbox,
    closeInbox,
    refreshInbox,
    markAsRead,
    openNotification,
  } = useNotifications()

  const goSettings = () => {
    closeInbox()
    navigate('/settings')
  }

  return (
    <Dialog open={inboxOpen} onOpenChange={(open) => { if (!open) closeInbox() }}>
      <DialogContent className="flex max-h-[85dvh] flex-col sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Bell className="size-4 text-primary" aria-hidden="true" />
            <span>通知收件箱</span>
            {unreadCount > 0 ? (
              <span className="rounded-full bg-primary/12 px-2 py-0.5 text-xs font-medium text-primary">
                {unreadCount} 条未读
              </span>
            ) : null}
          </DialogTitle>
          <DialogDescription>
            查看 Lexi Tracker 的学习提醒、版本更新与官方公告。
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto py-1 pr-0.5">
          {authStatus !== 'signed-in' ? (
            <div className="rounded-xl border border-dashed border-border bg-muted/30 px-4 py-8 text-center">
              <p className="text-sm font-medium text-foreground">登录后可接收云端通知</p>
              <p className="mt-1 text-xs text-muted-foreground">
                未登录状态下，本机学习提醒仍可在「设置」中开启。
              </p>
            </div>
          ) : loadingInbox && notifications.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              <span>正在拉取通知…</span>
            </div>
          ) : notifications.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-muted/30 px-4 py-8 text-center">
              <p className="text-sm font-medium text-foreground">暂无新通知</p>
              <p className="mt-1 text-xs text-muted-foreground">
                有新的版本更新、活动或备考提醒时会出现在这里。
              </p>
            </div>
          ) : (
            notifications.map((item) => {
              const unread = !item.readAt
              return (
                <article
                  key={item.id}
                  className={cn(
                    'rounded-xl border p-3.5 transition-colors',
                    unread
                      ? 'border-primary/30 bg-primary/[0.04]'
                      : 'border-border/80 bg-background/70',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      {unread ? (
                        <span className="size-2 shrink-0 rounded-full bg-primary" aria-label="未读" />
                      ) : null}
                      <span className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                        {CATEGORY_LABELS[item.category]}
                      </span>
                      {item.isTest ? (
                        <span className="rounded-md bg-amber-500/12 px-1.5 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                          测试
                        </span>
                      ) : null}
                    </div>
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {formatTimestamp(item.deliveredAt || item.scheduledAt)}
                    </span>
                  </div>
                  <h3 className="mt-2 text-sm font-semibold text-foreground">{item.title}</h3>
                  {item.body ? (
                    <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-muted-foreground">
                      {item.body}
                    </p>
                  ) : null}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => { void openNotification(item) }}
                      className="h-8 text-xs"
                    >
                      <ExternalLink className="size-3.5" aria-hidden="true" />
                      查看详情
                    </Button>
                    {unread ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => { void markAsRead(item) }}
                        className="h-8 text-xs text-muted-foreground"
                      >
                        <CheckCheck className="size-3.5" aria-hidden="true" />
                        标为已读
                      </Button>
                    ) : null}
                  </div>
                </article>
              )
            })
          )}
        </div>

        <DialogFooter className="flex-row items-center justify-between gap-2 sm:justify-between">
          <Button type="button" variant="ghost" size="sm" onClick={goSettings}>
            <Settings2 className="size-4" aria-hidden="true" />
            提醒设置
          </Button>
          <div className="flex items-center gap-2">
            {authStatus === 'signed-in' ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={loadingInbox}
                onClick={() => { void refreshInbox() }}
              >
                <RefreshCw className={cn('size-3.5', loadingInbox && 'animate-spin')} aria-hidden="true" />
                刷新
              </Button>
            ) : null}
            <Button type="button" size="sm" onClick={closeInbox}>
              关闭
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
