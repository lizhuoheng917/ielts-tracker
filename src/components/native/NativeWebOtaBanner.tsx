import { useEffect, useState } from 'react'
import { RefreshCw, X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { isNativeApp } from '@/lib/nativeRuntime'
import {
  applyPendingWebOtaNow,
  dismissWebOtaBanner,
  getWebOtaState,
  subscribeWebOtaState,
  type WebOtaState,
} from '@/lib/nativeWebOta'

/**
 * Option 1 silent OTA banner: stays invisible for regular updates (applied silently on next cold start),
 * and only shows a compact prompt when an urgent hotfix bundle has finished downloading.
 */
export function NativeWebOtaBanner() {
  const [ota, setOta] = useState<WebOtaState>(() => getWebOtaState())

  useEffect(() => {
    if (!isNativeApp()) return
    return subscribeWebOtaState(() => setOta(getWebOtaState()))
  }, [])

  if (!isNativeApp() || ota.status !== 'staged' || !ota.urgent || ota.dismissed) {
    return null
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-3 bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md items-center gap-3 rounded-xl border border-primary/30 bg-popover px-3.5 py-2.5 text-sm shadow-lg"
    >
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-foreground">新版本修复已就绪</p>
        <p className="truncate text-xs text-muted-foreground">
          {ota.releaseNotes[0] || `更新包 ${ota.pendingBundleId} 已下载完成`}
        </p>
      </div>
      <Button
        type="button"
        size="sm"
        className="shrink-0"
        onClick={() => {
          void applyPendingWebOtaNow()
        }}
      >
        <RefreshCw className="size-3.5" aria-hidden="true" />
        立即刷新
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="size-7 shrink-0"
        aria-label="稍后应用"
        onClick={dismissWebOtaBanner}
      >
        <X className="size-3.5" aria-hidden="true" />
      </Button>
    </div>
  )
}
