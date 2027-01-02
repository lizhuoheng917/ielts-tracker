import { useEffect, useId, useState } from 'react'
import { RotateCw } from 'lucide-react'

import { BrandMark } from '@/components/brand/brand-mark'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export interface TrackerLoadingViewProps {
  title?: string
  subtitle?: string
  variant?: 'fullscreen' | 'inline'
  onRetry?: () => void
  retryLabel?: string
  slowDelayMs?: number
  timeoutDelayMs?: number
}

export function TrackerLoadingView({
  title = '正在恢复你的学习空间…',
  subtitle = '正在连接云端与本机记录',
  variant = 'fullscreen',
  onRetry,
  retryLabel = '点击重试',
  slowDelayMs = 5000,
  timeoutDelayMs = 11000,
}: TrackerLoadingViewProps) {
  const gradientId = useId()
  const [phase, setPhase] = useState<'normal' | 'slow' | 'timeout'>('normal')
  const [isOffline, setIsOffline] = useState(() => (
    typeof navigator !== 'undefined' ? navigator.onLine === false : false
  ))

  useEffect(() => {
    const syncOnlineState = () => {
      setIsOffline(navigator.onLine === false)
    }
    window.addEventListener('online', syncOnlineState)
    window.addEventListener('offline', syncOnlineState)

    const slowTimer = window.setTimeout(() => {
      setPhase(current => (current === 'normal' ? 'slow' : current))
    }, slowDelayMs)
    const timeoutTimer = window.setTimeout(() => {
      setPhase('timeout')
    }, Math.max(timeoutDelayMs, slowDelayMs))

    return () => {
      window.removeEventListener('online', syncOnlineState)
      window.removeEventListener('offline', syncOnlineState)
      window.clearTimeout(slowTimer)
      window.clearTimeout(timeoutTimer)
    }
  }, [slowDelayMs, timeoutDelayMs])

  const hintText = phase === 'normal'
    ? ''
    : isOffline
      ? phase === 'timeout'
        ? '当前处于离线状态，检查网络后可重试或刷新页面。'
        : '当前网络似乎已断开，恢复连接后将自动继续。'
      : phase === 'timeout'
        ? '等待时间较长，你可以点击重试或刷新页面。'
        : '边缘节点连接稍慢，正在后台加速加载…'

  const isFullscreen = variant === 'fullscreen'

  const content = (
    <div
      className="flex w-full max-w-[340px] flex-col items-center gap-3.5 text-center"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="relative grid size-24 place-items-center" aria-hidden="true">
        <span className="tracker-dial-glow absolute -inset-2 rounded-full" />
        <svg className="absolute inset-0 size-24 opacity-55" viewBox="0 0 96 96" fill="none">
          <circle
            cx="48"
            cy="48"
            r="44"
            stroke="currentColor"
            className="text-indigo-500/25"
            strokeWidth="1.5"
            strokeDasharray="2 6"
          />
        </svg>
        <svg className="tracker-dial-ring absolute inset-0 size-24" viewBox="0 0 96 96" fill="none">
          <circle cx="48" cy="48" r="40" stroke="rgba(79, 70, 229, 0.14)" strokeWidth="3" />
          <circle
            cx="48"
            cy="48"
            r="40"
            stroke={`url(#${gradientId})`}
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeDasharray="76 180"
          />
          <defs>
            <linearGradient id={gradientId} x1="8" y1="8" x2="88" y2="88" gradientUnits="userSpaceOnUse">
              <stop stopColor="#4f46e5" />
              <stop offset="0.55" stopColor="#7c3aed" />
              <stop offset="1" stopColor="#22d3ee" />
            </linearGradient>
          </defs>
        </svg>
        <BrandMark className="relative z-10 size-14" />
      </div>

      {isFullscreen && (
        <p className="mt-1 text-xl font-bold tracking-tight text-foreground">
          Lexi Tracker
        </p>
      )}

      <div className="space-y-1">
        <p className={cn(
          'font-medium text-foreground/90',
          isFullscreen ? 'text-sm' : 'text-[15px]',
        )}
        >
          {title}
        </p>
        {subtitle && (
          <p className="text-xs leading-relaxed text-muted-foreground">
            {subtitle}
          </p>
        )}
      </div>

      {hintText && (
        <p className="animate-in fade-in slide-in-from-bottom-1 text-xs leading-relaxed text-muted-foreground duration-300">
          {hintText}
        </p>
      )}

      {phase === 'timeout' && (
        <div className="animate-in fade-in slide-in-from-bottom-1 mt-1 flex flex-wrap items-center justify-center gap-2.5 duration-300">
          {onRetry && (
            <Button
              type="button"
              size="lg"
              onClick={onRetry}
              className="min-h-11 rounded-xl px-5"
            >
              <RotateCw className="size-4" aria-hidden="true" />
              {retryLabel}
            </Button>
          )}
          <Button
            type="button"
            variant={onRetry ? 'outline' : 'default'}
            size="lg"
            onClick={() => window.location.reload()}
            className="min-h-11 rounded-xl px-5"
          >
            刷新页面
          </Button>
        </div>
      )}
    </div>
  )

  if (!isFullscreen) {
    return (
      <div className="grid min-h-[42vh] place-items-center px-4 py-10">
        {content}
      </div>
    )
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-[radial-gradient(circle_at_12%_8%,oklch(0.72_0.17_282/0.16),transparent_31rem),radial-gradient(circle_at_88%_92%,oklch(0.82_0.13_210/0.16),transparent_28rem),var(--background)] px-5 pb-[calc(1.75rem+env(safe-area-inset-bottom))] pt-[calc(1.5rem+env(safe-area-inset-top))]">
      {content}
    </main>
  )
}
