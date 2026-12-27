export type LegacyDomainMigrationTarget = {
  readonly legacyHostname: string
  readonly newOrigin: string
  readonly newHostname: string
}

export const TRACKER_LEGACY_DOMAIN_MIGRATION: LegacyDomainMigrationTarget = {
  legacyHostname: 'ielts-tracker-6km.pages.dev',
  newOrigin: 'https://tracker.zhuoheng.me',
  newHostname: 'tracker.zhuoheng.me',
}

export const LEGACY_DOMAIN_MIGRATION_SESSION_KEY = 'lexi-legacy-domain-migration-dismissed-v1'

export type SessionStorageReader = Pick<Storage, 'getItem'>
export type SessionStorageWriter = Pick<Storage, 'setItem'>

/** Exact hostname match: the new domain, localhost, staging and previews return null. */
export function legacyMigrationTargetForHostname(
  hostname: string,
): LegacyDomainMigrationTarget | null {
  return hostname.trim().toLowerCase() === TRACKER_LEGACY_DOMAIN_MIGRATION.legacyHostname
    ? TRACKER_LEGACY_DOMAIN_MIGRATION
    : null
}

export function shouldShowLegacyDomainMigration(
  location: Pick<Location, 'hostname'>,
  storage?: SessionStorageReader | null,
): LegacyDomainMigrationTarget | null {
  const target = legacyMigrationTargetForHostname(location.hostname)
  if (!target) return null
  try {
    if (storage?.getItem(LEGACY_DOMAIN_MIGRATION_SESSION_KEY) === target.legacyHostname) return null
  } catch {
    // Storage can be unavailable in locked-down browsers; keep the warning visible.
  }
  return target
}

export function rememberLegacyDomainMigrationDismissal(
  target: LegacyDomainMigrationTarget,
  storage?: SessionStorageWriter | null,
): void {
  try {
    storage?.setItem(LEGACY_DOMAIN_MIGRATION_SESSION_KEY, target.legacyHostname)
  } catch {
    // If sessionStorage is unavailable the dialog still closes for this page load.
  }
}

export function legacyMigrationDestinationUrl(
  target: LegacyDomainMigrationTarget,
  location: Pick<Location, 'pathname' | 'search' | 'hash'>,
): string {
  const destination = new URL(target.newOrigin)
  destination.pathname = location.pathname || '/'
  destination.search = location.search || ''
  destination.hash = location.hash || ''
  return destination.toString()
}

export type LegacyDomainMigrationPromptReason = 'entry' | 'ai-blocked'

export type LegacyDomainMigrationPrompt = {
  readonly target: LegacyDomainMigrationTarget
  readonly reason: LegacyDomainMigrationPromptReason
}

type LegacyDomainMigrationPromptListener = (prompt: LegacyDomainMigrationPrompt) => void

const promptListeners = new Set<LegacyDomainMigrationPromptListener>()

/** Reads the current browser hostname; tests can inject an explicit hostname where needed. */
export function browserHostname(): string {
  if (typeof window === 'undefined') return ''
  try {
    return window.location?.hostname ?? ''
  } catch {
    return ''
  }
}

export function subscribeLegacyDomainMigrationPrompt(
  listener: LegacyDomainMigrationPromptListener,
): () => void {
  promptListeners.add(listener)
  return () => { promptListeners.delete(listener) }
}

/**
 * Broadcasts a forced migration prompt for a legacy hostname. This bypasses the
 * session dismissal so AI calls can re-open the dialog during the same session.
 */
export function requestLegacyDomainMigrationPrompt(
  hostname: string,
  reason: LegacyDomainMigrationPromptReason = 'ai-blocked',
): LegacyDomainMigrationPrompt | null {
  const target = legacyMigrationTargetForHostname(hostname)
  if (!target) return null
  const prompt = { target, reason }
  promptListeners.forEach((listener) => listener(prompt))
  return prompt
}

export function applyLegacyDomainMigrationPrompt(
  current: LegacyDomainMigrationPrompt | null,
  incoming: LegacyDomainMigrationPrompt,
  hostname: string,
): LegacyDomainMigrationPrompt | null {
  const target = legacyMigrationTargetForHostname(hostname)
  return target?.legacyHostname === incoming.target.legacyHostname ? incoming : current
}