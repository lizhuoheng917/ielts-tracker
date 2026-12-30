import { normalizeWorkspaceConfig, type WorkspaceConfig } from './workspaceConfig'

export const WORKSPACE_CONFIG_SYNC_SCHEMA_VERSION = 1 as const

export interface WorkspaceConfigSyncEnvelopeV1 {
  schemaVersion: typeof WORKSPACE_CONFIG_SYNC_SCHEMA_VERSION
  updatedAt: string
  config: WorkspaceConfig
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function createWorkspaceConfigEnvelope(
  config: WorkspaceConfig,
  updatedAt = new Date().toISOString(),
): WorkspaceConfigSyncEnvelopeV1 {
  return {
    schemaVersion: WORKSPACE_CONFIG_SYNC_SCHEMA_VERSION,
    updatedAt,
    config: normalizeWorkspaceConfig(config),
  }
}

export function parseWorkspaceConfigEnvelope(value: unknown): WorkspaceConfigSyncEnvelopeV1 | null {
  if (!isRecord(value)) return null
  if (value.schemaVersion !== WORKSPACE_CONFIG_SYNC_SCHEMA_VERSION) return null
  if (typeof value.updatedAt !== 'string' || !Number.isFinite(Date.parse(value.updatedAt))) return null
  return {
    schemaVersion: WORKSPACE_CONFIG_SYNC_SCHEMA_VERSION,
    updatedAt: value.updatedAt,
    config: normalizeWorkspaceConfig(value.config),
  }
}

/**
 * Deterministic last-writer-wins reconciliation for synced workspace configs.
 * Ties favor remote so multi-device convergence never oscillates.
 */
export function resolveWorkspaceConfigConflict(
  local: WorkspaceConfigSyncEnvelopeV1 | null,
  remote: WorkspaceConfigSyncEnvelopeV1 | null,
): { winner: 'local' | 'remote' | 'none'; envelope: WorkspaceConfigSyncEnvelopeV1 | null } {
  if (!local && !remote) return { winner: 'none', envelope: null }
  if (!local) return { winner: 'remote', envelope: remote }
  if (!remote) return { winner: 'local', envelope: local }

  const localMs = Date.parse(local.updatedAt)
  const remoteMs = Date.parse(remote.updatedAt)
  if (localMs > remoteMs) return { winner: 'local', envelope: local }
  return { winner: 'remote', envelope: remote }
}

export interface DebouncedSyncScheduler<T> {
  schedule: (payload: T) => void
  flushNow: () => Promise<void>
  cancel: () => void
  hasPending: () => boolean
}

/**
 * Coalesces rapid workspace config edits (e.g. typing a subject name or toggling
 * several switches) into a single upstream sync RPC after `delayMs`.
 */
export function createDebouncedSyncScheduler<T>(
  flushFn: (payload: T) => void | Promise<void>,
  delayMs = 3_000,
): DebouncedSyncScheduler<T> {
  let timer: ReturnType<typeof setTimeout> | null = null
  let pending: T | null = null
  let hasValue = false

  const clearTimer = () => {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
  }

  const flushNow = async () => {
    clearTimer()
    if (!hasValue) return
    const payload = pending as T
    pending = null
    hasValue = false
    await flushFn(payload)
  }

  return {
    schedule: (payload) => {
      pending = payload
      hasValue = true
      clearTimer()
      timer = setTimeout(() => {
        void flushNow()
      }, delayMs)
    },
    flushNow,
    cancel: () => {
      clearTimer()
      pending = null
      hasValue = false
    },
    hasPending: () => hasValue,
  }
}
