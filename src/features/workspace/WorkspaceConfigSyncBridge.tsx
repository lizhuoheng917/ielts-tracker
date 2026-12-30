import { useEffect, useRef } from 'react'

import { useAuth } from '@/auth/authContext'
import { STORAGE_PREFIX } from '@/lib/constants'
import { supabase } from '@/lib/supabase'
import { useSettingsStore } from '@/stores/settingsStore'
import { normalizeWorkspaceConfig, type WorkspaceConfig } from './workspaceConfig'
import {
  WORKSPACE_CONFIG_SYNC_SCHEMA_VERSION,
  createDebouncedSyncScheduler,
  createWorkspaceConfigEnvelope,
  parseWorkspaceConfigEnvelope,
  resolveWorkspaceConfigConflict,
  type WorkspaceConfigSyncEnvelopeV1,
} from './workspaceSyncAdapter'

function updatedAtStorageKey(userId: string): string {
  return `${STORAGE_PREFIX}:workspaceConfigUpdatedAt:${userId}`
}

function readLocalUpdatedAt(userId: string): string | null {
  try {
    const raw = localStorage.getItem(updatedAtStorageKey(userId))
    return raw && Number.isFinite(Date.parse(raw)) ? raw : null
  } catch {
    return null
  }
}

function writeLocalUpdatedAt(userId: string, timestamp: string): void {
  try {
    localStorage.setItem(updatedAtStorageKey(userId), timestamp)
  } catch {
    // Non-fatal; sync stays best-effort.
  }
}

function applyRemoteWorkspaceConfig(config: WorkspaceConfig): void {
  const normalized = normalizeWorkspaceConfig(config)
  useSettingsStore.setState((state) => ({
    workspaceConfig: normalized,
    showWordsDailySummary: normalized.enabledModules.words,
    dashboardCardVisibility: {
      ...state.dashboardCardVisibility,
      'words-summary': normalized.enabledModules.words,
    },
  }))
}

async function pushWorkspaceConfig(
  userId: string,
  envelope: WorkspaceConfigSyncEnvelopeV1,
): Promise<void> {
  if (!supabase) return
  const { data, error } = await supabase
    .from('tracker_workspace_configs')
    .upsert(
      {
        user_id: userId,
        schema_version: WORKSPACE_CONFIG_SYNC_SCHEMA_VERSION,
        config_json: envelope.config,
        updated_at: envelope.updatedAt,
      },
      { onConflict: 'user_id' },
    )
    .select('updated_at')
    .maybeSingle()
  if (error) {
    console.warn(`[workspace-config-sync] upload skipped: ${error.message}`)
    return
  }
  const authoritativeUpdatedAt = typeof data?.updated_at === 'string' && Number.isFinite(Date.parse(data.updated_at))
    ? data.updated_at
    : envelope.updatedAt
  writeLocalUpdatedAt(userId, authoritativeUpdatedAt)
}

/**
 * Best-effort 3-second debounced cloud sync for `workspaceConfig` across all
 * tiers (free / pro / max). Never runs while signed out, unbound, or in local
 * dev without Supabase configuration.
 */
export function WorkspaceConfigSyncBridge() {
  const { status, user, managedAiDataBinding } = useAuth()
  const accountUserId = status === 'signed-in' && managedAiDataBinding.status === 'bound'
    ? user?.id ?? null
    : null
  const suppressNextLocalRef = useRef(false)

  useEffect(() => {
    if (!accountUserId || !supabase) return
    const client = supabase
    let cancelled = false
    let ready = false

    const scheduler = createDebouncedSyncScheduler<WorkspaceConfigSyncEnvelopeV1>(
      async (envelope) => {
        if (cancelled) return
        await pushWorkspaceConfig(accountUserId, envelope)
      },
      3_000,
    )

    const initialSync = async () => {
      try {
        const { data, error } = await client
          .from('tracker_workspace_configs')
          .select('schema_version, config_json, updated_at')
          .eq('user_id', accountUserId)
          .maybeSingle()

        if (cancelled) return
        if (error) {
          console.warn(`[workspace-config-sync] fetch skipped: ${error.message}`)
          ready = true
          return
        }

        const remoteEnvelope = data
          ? parseWorkspaceConfigEnvelope({
              schemaVersion: data.schema_version,
              updatedAt: data.updated_at,
              config: data.config_json,
            })
          : null
        const localUpdatedAt = readLocalUpdatedAt(accountUserId)
        const localConfig = useSettingsStore.getState().workspaceConfig
        const localEnvelope = localUpdatedAt
          ? createWorkspaceConfigEnvelope(localConfig, localUpdatedAt)
          : remoteEnvelope
            ? null
            : createWorkspaceConfigEnvelope(localConfig)

        const decision = resolveWorkspaceConfigConflict(localEnvelope, remoteEnvelope)
        if (decision.winner === 'remote' && decision.envelope) {
          suppressNextLocalRef.current = true
          applyRemoteWorkspaceConfig(decision.envelope.config)
          writeLocalUpdatedAt(accountUserId, decision.envelope.updatedAt)
        } else if (decision.winner === 'local' && decision.envelope) {
          await pushWorkspaceConfig(accountUserId, decision.envelope)
        }
      } finally {
        ready = true
      }
    }

    void initialSync()

    let previousConfig = useSettingsStore.getState().workspaceConfig
    const unsubscribe = useSettingsStore.subscribe((state) => {
      if (state.workspaceConfig === previousConfig) return
      previousConfig = state.workspaceConfig
      if (suppressNextLocalRef.current) {
        suppressNextLocalRef.current = false
        return
      }
      if (!ready) return
      const now = new Date().toISOString()
      writeLocalUpdatedAt(accountUserId, now)
      scheduler.schedule(createWorkspaceConfigEnvelope(state.workspaceConfig, now))
    })

    return () => {
      cancelled = true
      unsubscribe()
      scheduler.cancel()
    }
  }, [accountUserId])

  return null
}
