export type WorkspaceTierId = 'free' | 'pro' | 'max'

export const WORKSPACE_TIER_IDS: readonly WorkspaceTierId[] = ['free', 'pro', 'max']

export interface WorkspaceEntitlements {
  tier: WorkspaceTierId
  label: string
  /** Soft upper bound on user-configured core subjects (server remains authoritative). */
  maxCustomSubjects: number
  /** Number of independent workspace profiles (e.g. Kaoyan + CET6 + Finals). */
  maxProfiles: number
  /** Maximum additional countdown milestones per profile. */
  maxMilestones: number
  /** Whether workspace configuration itself syncs across devices. */
  cloudSyncWorkspaceConfig: boolean
  /** Whether config version history / rollback is retained (disabled to save storage). */
  configVersionHistory: boolean
  /** Cloud-synced learning record ceiling before older entries remain local-only. */
  maxCloudRecords: number
  /** Rolling 30-day shared AI credit pool (draft value; server overrides). */
  monthlyAiCredits: number
  /** Allows Markdown / CSV analytics exports beyond local JSON backup. */
  allowAdvancedExport: boolean
}

/**
 * Single client-side source of truth for the three planned tiers.
 * Exact limits and pricing remain configurable before billing goes live;
 * production enforcement must always be backed by server-side checks.
 */
export const WORKSPACE_TIER_ENTITLEMENTS: Record<WorkspaceTierId, WorkspaceEntitlements> = {
  free: {
    tier: 'free',
    label: '免费版 Free',
    maxCustomSubjects: 6,
    maxProfiles: 1,
    maxMilestones: 4,
    cloudSyncWorkspaceConfig: true,
    configVersionHistory: false,
    maxCloudRecords: 300,
    monthlyAiCredits: 15,
    allowAdvancedExport: false,
  },
  pro: {
    tier: 'pro',
    label: '进阶版 Pro',
    maxCustomSubjects: 12,
    maxProfiles: 3,
    maxMilestones: 10,
    cloudSyncWorkspaceConfig: true,
    configVersionHistory: false,
    maxCloudRecords: 5_000,
    monthlyAiCredits: 120,
    allowAdvancedExport: true,
  },
  max: {
    tier: 'max',
    label: '旗舰冲刺版 Max',
    maxCustomSubjects: 30,
    maxProfiles: 10,
    maxMilestones: 30,
    cloudSyncWorkspaceConfig: true,
    configVersionHistory: false,
    maxCloudRecords: 20_000,
    monthlyAiCredits: 350,
    allowAdvancedExport: true,
  },
}

export function isWorkspaceTierId(value: unknown): value is WorkspaceTierId {
  return typeof value === 'string' && (WORKSPACE_TIER_IDS as readonly string[]).includes(value)
}

export function getWorkspaceEntitlements(tier: unknown): WorkspaceEntitlements {
  return WORKSPACE_TIER_ENTITLEMENTS[isWorkspaceTierId(tier) ? tier : 'free']
}

export interface EntitlementLimitStatus {
  allowed: boolean
  current: number
  limit: number
  remaining: number
}

export function checkEntitlementLimit(current: number, limit: number): EntitlementLimitStatus {
  const safeCurrent = Number.isFinite(current) && current > 0 ? Math.floor(current) : 0
  const safeLimit = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 0
  return {
    allowed: safeCurrent < safeLimit,
    current: safeCurrent,
    limit: safeLimit,
    remaining: Math.max(0, safeLimit - safeCurrent),
  }
}
