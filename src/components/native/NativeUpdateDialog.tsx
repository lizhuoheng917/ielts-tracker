import { useEffect, useState } from 'react'
import { Download, ExternalLink, LoaderCircle, RefreshCw, ShieldAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  dismissNativeUpdate,
  formatApkSize,
  getNativeUpdateState,
  initNativeUpdateListener,
  openNativeInstallPermission,
  openNativeUpdateInBrowser,
  retryInstallCachedNativeApk,
  startNativeUpdateDownload,
  subscribeNativeUpdateState,
  type NativeUpdateState,
} from '@/lib/nativeAppUpdater'
import { isNativeApp } from '@/lib/nativeRuntime'

export function NativeUpdateDialog() {
  const [updateState, setUpdateState] = useState<NativeUpdateState>(() => getNativeUpdateState())

  useEffect(() => {
    if (!isNativeApp()) return
    const unsubscribe = subscribeNativeUpdateState(() => {
      setUpdateState(getNativeUpdateState())
    })
    const cleanup = initNativeUpdateListener()
    return () => {
      unsubscribe()
      cleanup()
    }
  }, [])

  if (!isNativeApp()) return null
  const { status, latest, currentVersion, forceUpdate, progress, error, dismissed } = updateState
  const visible = Boolean(latest) && (forceUpdate || !dismissed) && (
    status === 'available'
    || status === 'downloading'
    || status === 'permission-required'
    || status === 'installing'
    || status === 'error'
  )

  if (!visible || !latest) return null

  const sizeLabel = formatApkSize(latest.sizeBytes)

  return (
    <div
      className="fixed inset-0 z-[250] flex items-center justify-center bg-black/50 p-5 backdrop-blur-[3px]"
      role="presentation"
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="tracker-native-update-title"
        className="w-full max-w-sm rounded-2xl border border-primary/25 bg-card p-5 text-card-foreground shadow-2xl"
      >
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"
          >
            {status === 'permission-required' ? <ShieldAlert className="size-5" /> : <Download className="size-5" />}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="tracker-native-update-title" className="text-base font-semibold leading-6 text-foreground">
                {forceUpdate ? '需要更新后继续使用' : '发现新版本'}
              </h2>
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                v{latest.versionName}
              </span>
            </div>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              {currentVersion ? `当前版本 v${currentVersion.versionName}` : 'Lexi Tracker Android'}
              {sizeLabel ? ` · 安装包约 ${sizeLabel}` : ''}
            </p>
          </div>
        </div>

        {latest.releaseNotes.length > 0 && (
          <div className="mt-3.5 max-h-40 overflow-y-auto rounded-xl border border-border/80 bg-muted/25 px-3 py-2.5 text-xs leading-5 text-muted-foreground">
            <ul className="list-disc space-y-1 pl-4">
              {latest.releaseNotes.map((note, idx) => (
                <li key={`${idx}-${note}`}>{note}</li>
              ))}
            </ul>
          </div>
        )}

        {status === 'downloading' && (
          <div className="mt-4 space-y-2" aria-live="polite">
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-150"
                style={{ width: `${Math.max(4, progress)}%` }}
              />
            </div>
            <p className="flex items-center justify-between text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <LoaderCircle className="size-3.5 animate-spin text-primary" aria-hidden="true" />
                正在下载并校验安装包…
              </span>
              <span className="font-medium text-foreground">{progress}%</span>
            </p>
          </div>
        )}

        {status === 'permission-required' && (
          <p className="mt-3.5 rounded-xl border border-warning-border bg-warning-surface px-3 py-2.5 text-xs leading-5 text-warning-foreground">
            安装包已下载并校验完成。请先在系统设置中允许 Lexi Tracker「安装未知应用」，返回后将自动继续安装。
          </p>
        )}

        {status === 'installing' && (
          <p className="mt-3.5 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2.5 text-xs leading-5 text-foreground">
            已唤起系统安装器，请确认安装以完成升级。
          </p>
        )}

        {status === 'error' && error && (
          <p role="alert" className="mt-3.5 rounded-xl border border-danger-border bg-danger-surface px-3 py-2.5 text-xs leading-5 text-danger-foreground">
            {error}
          </p>
        )}

        <div className="mt-4 flex flex-col gap-2">
          {status === 'permission-required' ? (
            <Button type="button" className="min-h-11 w-full" onClick={() => void openNativeInstallPermission()}>
              去授权安装权限
            </Button>
          ) : status === 'installing' ? (
            <Button type="button" className="min-h-11 w-full" onClick={() => void retryInstallCachedNativeApk()}>
              <RefreshCw className="size-4" aria-hidden="true" />
              重新唤起安装器
            </Button>
          ) : (
            <Button
              type="button"
              className="min-h-11 w-full"
              disabled={status === 'downloading'}
              onClick={() => void startNativeUpdateDownload()}
            >
              {status === 'downloading' ? (
                <>
                  <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                  下载中 {progress}%
                </>
              ) : status === 'error' ? '重试下载' : '立即下载更新'}
            </Button>
          )}

          <div className="flex gap-2">
            {!forceUpdate && status !== 'downloading' && (
              <Button type="button" variant="outline" className="min-h-10 flex-1" onClick={dismissNativeUpdate}>
                稍后再说
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              className="min-h-10 flex-1"
              onClick={() => void openNativeUpdateInBrowser()}
            >
              <ExternalLink className="size-3.5" aria-hidden="true" />
              浏览器下载
            </Button>
          </div>
        </div>
      </section>
    </div>
  )
}
