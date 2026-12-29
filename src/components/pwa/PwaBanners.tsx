import { Download, RefreshCw, WifiOff, X } from 'lucide-react'
import { useLocation } from 'react-router-dom'

import { Button } from '@/components/ui/button'
import {
  applyTrackerPwaUpdate,
  dismissTrackerPwaInstall,
  triggerTrackerPwaInstall,
  useTrackerPwaRuntime,
} from '@/lib/pwaRuntime'
import { useTimerStore } from '@/stores/timerStore'

export function PwaOfflineBanner() {
  const { isOnline } = useTrackerPwaRuntime()
  if (isOnline) return null

  return (
    <div
      role="status"
      aria-live="polite"
      className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-warning-border bg-warning-surface px-3.5 py-2.5 text-xs text-warning-foreground"
    >
      <WifiOff className="size-4 shrink-0" aria-hidden="true" />
      <span className="font-medium">当前处于离线状态</span>
      <span className="text-warning-foreground/85">
        本地查看、计时与记录照常可用，联网后自动同步；AI 助手需联网使用。
      </span>
    </div>
  )
}

export function PwaInstallCard() {
  const { pathname } = useLocation()
  const { installMode, installDismissed } = useTrackerPwaRuntime()
  if (pathname !== '/' || installMode === 'none' || installDismissed) return null

  return (
    <section
      aria-label="安装 Lexi Tracker 到主屏幕"
      className="mb-4 flex flex-col gap-3 rounded-2xl border border-primary/20 bg-card p-3.5 shadow-sm sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex min-w-0 items-start gap-3">
        <span
          aria-hidden="true"
          className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"
        >
          <Download className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold leading-5 text-foreground">
            把 Lexi Tracker 添加到主屏幕
          </p>
          <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
            {installMode === 'prompt'
              ? '安装后可全屏使用、离线打开并随时计时记录。'
              : '轻点浏览器底部分享按钮，选择「添加到主屏幕」，即可全屏离线使用。'}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 items-center justify-end gap-2">
        {installMode === 'prompt' ? (
          <Button
            type="button"
            size="sm"
            onClick={() => {
              void triggerTrackerPwaInstall()
            }}
          >
            立即安装
          </Button>
        ) : null}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={dismissTrackerPwaInstall}
        >
          {installMode === 'prompt' ? '暂不' : '知道了'}
        </Button>
      </div>
    </section>
  )
}

export function PwaUpdateBanner() {
  const { updateAvailable } = useTrackerPwaRuntime()
  const timerStatus = useTimerStore((state) => state.status)
  if (!updateAvailable || timerStatus === 'running') return null

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-card/95 p-3 pl-4 shadow-xl backdrop-blur-md md:bottom-6"
    >
      <div className="flex min-w-0 items-center gap-2.5 text-xs font-medium text-foreground">
        <RefreshCw className="size-4 shrink-0 text-primary" aria-hidden="true" />
        <span className="truncate">有新版本可用，点击刷新即可更新</span>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <Button
          type="button"
          size="sm"
          onClick={() => {
            applyTrackerPwaUpdate()
          }}
        >
          立即刷新
        </Button>
        <span className="sr-only">
          <X className="size-4" aria-hidden="true" />
        </span>
      </div>
    </div>
  )
}
