import { useEffect, useRef, useState } from 'react'
import {
  applyLegacyDomainMigrationPrompt,
  legacyDomainMigrationPromptDestination,
  legacyDomainRegistrationPrompt,
  rememberLegacyDomainMigrationDismissal,
  shouldShowLegacyDomainMigration,
  subscribeLegacyDomainMigrationPrompt,
  type LegacyDomainMigrationPrompt,
  type LegacyDomainMigrationPromptReason,
  type LegacyDomainMigrationTarget,
} from './legacyDomainMigration'

type BrowserLocation = Pick<Location, 'hostname' | 'pathname' | 'search' | 'hash'>

export type LegacyDomainMigrationDialogProps = {
  target: LegacyDomainMigrationTarget
  destinationUrl: string
  reason?: LegacyDomainMigrationPromptReason
  onNavigate: (url: string) => void
  onDismiss: () => void
}

export function LegacyDomainMigrationDialog({
  target,
  destinationUrl,
  reason = 'entry',
  onNavigate,
  onDismiss,
}: LegacyDomainMigrationDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const primaryButtonRef = useRef<HTMLButtonElement>(null)
  const registerBlocked = reason === 'register-blocked'

  useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const initialFocus = primaryButtonRef.current ?? dialogRef.current
    initialFocus?.focus({ preventScroll: true })

    const handleKeyDown = (event: KeyboardEvent) => {
      // Keep every key inside the migration dialog. Esc must never dismiss it.
      event.stopImmediatePropagation()
      if (event.key === 'Escape') {
        event.preventDefault()
        return
      }
      if (event.key !== 'Tab') return
      const container = dialogRef.current
      if (!container) return
      const focusable = Array.from(container.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      ))
      if (focusable.length === 0) {
        event.preventDefault()
        container.focus({ preventScroll: true })
        return
      }
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const active = document.activeElement
      if (event.shiftKey) {
        if (active === first || !container.contains(active)) {
          event.preventDefault()
          last.focus({ preventScroll: true })
        }
      } else if (active === last || !container.contains(active)) {
        event.preventDefault()
        first.focus({ preventScroll: true })
      }
    }

    window.addEventListener('keydown', handleKeyDown, true)
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true)
      if (previouslyFocused && previouslyFocused !== document.body && document.contains(previouslyFocused)) {
        previouslyFocused.focus({ preventScroll: true })
      }
    }
  }, [])

  const describedBy = registerBlocked
    ? 'legacy-domain-migration-description'
    : reason === 'ai-blocked'
      ? 'legacy-domain-migration-description legacy-domain-migration-notice legacy-domain-migration-ai-notice'
      : 'legacy-domain-migration-description legacy-domain-migration-notice'

  return (
    <div
      className="fixed inset-0 z-[300] grid place-items-center bg-black/50 p-4 backdrop-blur-sm"
      data-legacy-hostname={target.legacyHostname}
      data-migration-reason={reason}
      onMouseDown={event => {
        if (event.target === event.currentTarget) event.preventDefault()
      }}
    >
      <div
        ref={dialogRef}
        className="max-h-[88dvh] w-full max-w-[460px] overflow-y-auto rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-2xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40 sm:p-7"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="legacy-domain-migration-title"
        aria-describedby={describedBy}
        tabIndex={-1}
      >
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
          DOMAIN MIGRATION
        </p>
        <h2
          id="legacy-domain-migration-title"
          className="mt-2 text-xl font-semibold leading-snug tracking-tight text-foreground sm:text-[22px]"
        >
          本站已迁移至新域名 {target.newHostname}
        </h2>
        <p id="legacy-domain-migration-description" className="mt-2.5 text-sm leading-7 text-muted-foreground">
          {registerBlocked
            ? <>本站已迁移至新域名 <strong className="font-semibold text-foreground">{target.newHostname}</strong>，新用户注册请前往新网址完成。</>
            : <>本站已迁移至新域名 <strong className="font-semibold text-foreground">{target.newHostname}</strong>，旧地址已停止使用；请前往新域名登录使用。</>}
        </p>
        {reason === 'ai-blocked' && (
          <p
            id="legacy-domain-migration-ai-notice"
            className="mt-4 rounded-xl border border-primary/30 bg-primary/5 p-3.5 text-[13px] font-semibold leading-6 text-foreground"
          >
            AI 功能已停止在旧地址提供，请前往新域名登录后使用。
          </p>
        )}
        {!registerBlocked && (
          <div
            id="legacy-domain-migration-notice"
            className="mt-4 rounded-xl border border-warning/30 bg-warning-surface/50 p-3.5 text-[13px] leading-6 text-foreground"
          >
            <strong className="block text-xs font-semibold text-warning-foreground">提醒</strong>
            <p className="mt-1">如本机旧地址里还有未同步的学习内容，请先登录并确认同步完成，再前往新域名，避免内容丢失。</p>
          </div>
        )}
        <div className="mt-5 grid gap-2.5">
          <button
            ref={primaryButtonRef}
            type="button"
            className="min-h-11 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground shadow-sm transition hover:opacity-95 focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
            onClick={() => onNavigate(destinationUrl)}
          >
            {registerBlocked ? '前往新网址注册' : '前往新域名登录'}
          </button>
          <button
            type="button"
            className="min-h-11 rounded-xl border border-border bg-background px-4 py-3 text-sm font-medium text-foreground transition hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
            onClick={onDismiss}
          >
            {registerBlocked ? '返回' : '我还有未同步内容，先同步'}
          </button>
        </div>
      </div>
    </div>
  )
}

export type LegacyDomainMigrationGateProps = {
  hostname?: string
  location?: BrowserLocation
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null
  navigate?: (url: string) => void
}

function browserSessionStorage(): Storage | null {
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

function browserLocation(): BrowserLocation {
  if (typeof window === 'undefined') return { hostname: '', pathname: '/', search: '', hash: '' }
  return window.location
}

function navigateBrowser(url: string) {
  window.location.assign(url)
}

export function LegacyDomainMigrationGate({
  hostname,
  location,
  storage,
  navigate = navigateBrowser,
}: LegacyDomainMigrationGateProps) {
  const [prompt, setPrompt] = useState<LegacyDomainMigrationPrompt | null>(() => {
    const currentLocation = location ?? browserLocation()
    const currentHostname = hostname ?? currentLocation.hostname
    if (!currentHostname) return null
    if (currentLocation.pathname === '/register') {
      const registrationPrompt = legacyDomainRegistrationPrompt(currentHostname, currentLocation)
      if (registrationPrompt) return registrationPrompt
    }
    const currentStorage = storage === undefined ? browserSessionStorage() : storage
    const target = shouldShowLegacyDomainMigration({ hostname: currentHostname }, currentStorage)
    return target ? { target, reason: 'entry' } : null
  })
  const effectiveHostname = hostname ?? (location ?? browserLocation()).hostname

  useEffect(() => subscribeLegacyDomainMigrationPrompt((incoming) => {
    setPrompt(current => applyLegacyDomainMigrationPrompt(current, incoming, effectiveHostname))
  }), [effectiveHostname])

  if (!prompt) return null

  const destinationUrl = legacyDomainMigrationPromptDestination(prompt, location ?? browserLocation())
  return (
    <LegacyDomainMigrationDialog
      reason={prompt.reason}
      target={prompt.target}
      destinationUrl={destinationUrl}
      onNavigate={navigate}
      onDismiss={() => {
        const currentStorage = storage === undefined ? browserSessionStorage() : storage
        rememberLegacyDomainMigrationDismissal(prompt.target, currentStorage)
        setPrompt(null)
      }}
    />
  )
}