import { useState } from 'react'
import { ChevronDown, Download, RefreshCw, WifiOff } from 'lucide-react'
import { useLocation } from 'react-router-dom'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  applyTrackerPwaUpdate,
  dismissTrackerPwaInstall,
  dismissTrackerPwaUpdate,
  triggerTrackerPwaInstall,
  useTrackerPwaRuntime,
} from '@/lib/pwaRuntime'
import { useTimerStore } from '@/stores/timerStore'
import { isNativeApp } from '@/lib/nativeRuntime'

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
  if (isNativeApp() || pathname !== '/' || installMode === 'none' || installDismissed) return null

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
  const {
    updateAvailable,
    updateDismissed,
    updateVersionLabel,
    updateNotes,
  } = useTrackerPwaRuntime()
  const timerStatus = useTimerStore((state) => state.status)
  const [notesExpanded, setNotesExpanded] = useState(false)
  if (isNativeApp() || !updateAvailable || updateDismissed || timerStatus === 'running') return null

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/45 p-5 backdrop-blur-[3px]"
      role="presentation"
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="tracker-pwa-update-title"
        className="w-full max-w-sm rounded-2xl border border-primary/25 bg-card p-5 text-card-foreground shadow-2xl"
      >
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"
          >
            <RefreshCw className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="tracker-pwa-update-title" className="text-base font-semibold leading-6 text-foreground">
                发现新版本
              </h2>
              {updateVersionLabel && (
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                  v{updateVersionLabel}
                </span>
              )}
            </div>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              应用已发布更新，点击刷新即可立即使用最新版本。
            </p>
          </div>
        </div>

        <div className="mt-3.5 rounded-xl border border-border/80 bg-muted/25">
          <button
            type="button"
            aria-expanded={notesExpanded}
            aria-controls="tracker-pwa-update-notes"
            onClick={() => setNotesExpanded((prev) => !prev)}
            className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-xs font-medium text-foreground transition-colors hover:bg-muted/50 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span>查看本次更新内容{updateNotes.length > 0 ? `（${updateNotes.length} 项）` : ''}</span>
            <ChevronDown
              className={cn('size-4 shrink-0 text-muted-foreground transition-transform duration-200', notesExpanded && 'rotate-180')}
              aria-hidden="true"
            />
          </button>
          {notesExpanded && (
            <div
              id="tracker-pwa-update-notes"
              className="max-h-40 overflow-y-auto border-t border-border/70 px-3 py-2.5 text-xs leading-5 text-muted-foreground"
            >
              {updateNotes.length > 0 ? (
                <ul className="space-y-1.5 list-disc pl-4">
                  {updateNotes.map((note, index) => (
                    <li key={`${index}-${note}`}>{note}</li>
                  ))}
                </ul>
              ) : (
                <p>本次包含体验优化与稳定性修复，刷新后即可立即生效。</p>
              )}
            </div>
          )}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={dismissTrackerPwaUpdate}
          >
            稍后再说
          </Button>
          <Button
            type="button"
            className="min-h-11"
            onClick={() => {
              applyTrackerPwaUpdate()
            }}
          >
            立即刷新
          </Button>
        </div>
      </section>
    </div>
  )
}
