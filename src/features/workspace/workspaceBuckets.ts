import { STORAGE_PREFIX } from '@/lib/constants'
import { WORKSPACE_PROFILE_IDS, type WorkspaceProfileId } from './workspaceConfig'

export const WORKSPACE_PROFILE_BUCKETS_KEY = `${STORAGE_PREFIX}:workspaceProfileBuckets`

export type WorkspaceBucketEntityKind = 'study_plan' | 'practice_record' | 'timer_record'

/**
 * Lightweight local index mapping record IDs to their owning `profileId`.
 * Records without an entry default to `'ielts'` so all legacy IELTS records
 * stay safely isolated without altering existing sync RPC payloads.
 */
export type WorkspaceProfileBucketMap = Record<string, WorkspaceProfileId>

function isWorkspaceProfileId(value: unknown): value is WorkspaceProfileId {
  return typeof value === 'string' && (WORKSPACE_PROFILE_IDS as readonly string[]).includes(value)
}

export function makeBucketKey(entityKind: WorkspaceBucketEntityKind, entityId: string): string {
  return `${entityKind}:${entityId}`
}

export function resolveRecordProfileId(
  entityKind: WorkspaceBucketEntityKind,
  entityId: string,
  bucketMap: WorkspaceProfileBucketMap,
  fallbackProfileId: WorkspaceProfileId = 'ielts',
): WorkspaceProfileId {
  const candidate = bucketMap[makeBucketKey(entityKind, entityId)]
  return isWorkspaceProfileId(candidate) ? candidate : fallbackProfileId
}

export function assignRecordProfileBucket(
  bucketMap: WorkspaceProfileBucketMap,
  entityKind: WorkspaceBucketEntityKind,
  entityId: string,
  profileId: WorkspaceProfileId,
): WorkspaceProfileBucketMap {
  return {
    ...bucketMap,
    [makeBucketKey(entityKind, entityId)]: profileId,
  }
}

export function filterRecordsByProfile<T extends { id: string }>(
  records: readonly T[],
  entityKind: WorkspaceBucketEntityKind,
  activeProfileId: WorkspaceProfileId,
  bucketMap: WorkspaceProfileBucketMap,
): T[] {
  return records.filter(
    (record) => resolveRecordProfileId(entityKind, record.id, bucketMap) === activeProfileId,
  )
}

export function filterPlanExecutionsByProfile<T extends { planId: string }>(
  executions: readonly T[],
  allowedPlans: readonly { id: string }[],
): T[] {
  if (allowedPlans.length === 0) return []
  const allowedIds = new Set(allowedPlans.map((plan) => plan.id))
  return executions.filter((execution) => allowedIds.has(execution.planId))
}

export function summarizeProfileBuckets<T extends { id: string }>(
  records: readonly T[],
  entityKind: WorkspaceBucketEntityKind,
  bucketMap: WorkspaceProfileBucketMap,
): Record<WorkspaceProfileId, number> {
  const counts: Record<WorkspaceProfileId, number> = {
    ielts: 0,
    kaoyan: 0,
    general: 0,
  }
  for (const record of records) {
    const profileId = resolveRecordProfileId(entityKind, record.id, bucketMap)
    counts[profileId] += 1
  }
  return counts
}

export function readProfileBucketsFromStorage(
  storage: Pick<Storage, 'getItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null,
): WorkspaceProfileBucketMap {
  if (!storage) return {}
  try {
    const raw = storage.getItem(WORKSPACE_PROFILE_BUCKETS_KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {}
    const sanitized: WorkspaceProfileBucketMap = {}
    for (const [key, value] of Object.entries(parsed)) {
      if (isWorkspaceProfileId(value)) sanitized[key] = value
    }
    return sanitized
  } catch {
    return {}
  }
}

export function writeProfileBucketsToStorage(
  bucketMap: WorkspaceProfileBucketMap,
  storage: Pick<Storage, 'setItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null,
): boolean {
  if (!storage) return false
  try {
    storage.setItem(WORKSPACE_PROFILE_BUCKETS_KEY, JSON.stringify(bucketMap))
    return true
  } catch {
    return false
  }
}
