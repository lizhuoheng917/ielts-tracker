import { useState } from 'react'
import { LoaderCircle, ShieldCheck } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { GuestDataSummary } from '@/features/onboarding/trackerOnboarding'

export interface DataBindingClaimModalProps {
  open: boolean
  email?: string | null
  summary: GuestDataSummary
  onConfirm: () => Promise<{ ok: boolean; message?: string }>
  onDefer: () => void
}

export function DataBindingClaimModal({
  open,
  email,
  summary,
  onConfirm,
  onDefer,
}: DataBindingClaimModalProps) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const hasGuestData = summary.totalCount > 0

  const handleConfirm = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const result = await onConfirm()
      if (!result.ok) {
        setError(result.message || '暂时无法完成确认，请稍后再试。')
      }
    } catch {
      setError('暂时无法完成确认，请稍后再试。')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !busy) onDefer()
      }}
    >
      <DialogContent className="max-w-[calc(100vw-1.5rem)] rounded-2xl p-0 sm:max-w-md">
        <DialogHeader className="border-b border-border/80 px-5 pb-4 pt-5 pr-12">
          <DialogTitle className="flex items-center gap-2.5 text-lg">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <ShieldCheck className="size-4.5" aria-hidden="true" />
            </span>
            {hasGuestData ? '确认本机学习记录归属' : '开启云同步与内置 AI'}
          </DialogTitle>
          <DialogDescription className="mt-1 text-xs leading-5 sm:text-sm">
            {email ? `当前登录账号：${email}` : '确认后即可在当前账号下启用云同步与内置 AI。'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3.5 px-5 py-4 text-sm leading-6 text-muted-foreground">
          {hasGuestData ? (
            <>
              <p>
                检测到这台设备上有 <strong className="text-foreground">{summary.totalCount}</strong> 条尚未绑定账号的本机学习记录。确认归属当前账号后，将立即开启云同步与内置 AI。
              </p>
              <div className="grid grid-cols-2 gap-2" aria-label="本机待确认记录摘要">
                {summary.items.map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between rounded-xl border border-border/80 bg-muted/30 px-3 py-2 text-xs"
                  >
                    <span className="text-muted-foreground">{item.label}</span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {item.count} {item.unit}
                    </span>
                  </div>
                ))}
              </div>
              <p className="text-xs leading-5 text-muted-foreground">
                日记、AI 对话与报告不会随普通学习同步自动上传；未确认前不会上传、覆盖或删除任何本机数据。
              </p>
            </>
          ) : (
            <>
              <p>
                这台设备目前还没有历史学习记录。点击确认后，Lexi Tracker 将以当前账号开启多端同步，并解锁 AI 写作批改、计划草案与学习建议。
              </p>
              <p className="text-xs leading-5 text-muted-foreground">
                若暂不开启，你仍可继续在本机使用，稍后随时可在侧栏「Lexi 账号」弹窗中确认。
              </p>
            </>
          )}

          {error && (
            <p role="alert" className="rounded-xl border border-destructive/20 bg-destructive/5 px-3 py-2 text-xs leading-5 text-destructive">
              {error}
            </p>
          )}
        </div>

        <DialogFooter className="flex-row items-center justify-between gap-2 border-t border-border/80 px-5 py-3.5 sm:justify-between">
          <Button type="button" variant="ghost" onClick={onDefer} disabled={busy}>
            稍后再说
          </Button>
          <Button type="button" onClick={() => void handleConfirm()} disabled={busy} aria-busy={busy}>
            {busy && <LoaderCircle className="animate-spin" aria-hidden="true" />}
            {busy
              ? '正在确认…'
              : hasGuestData
                ? '确认归属并开启同步与 AI'
                : '开启云同步与内置 AI'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
