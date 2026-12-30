import { describe, expect, it } from 'vitest'

import {
  WORKSPACE_TIER_ENTITLEMENTS,
  checkEntitlementLimit,
  getWorkspaceEntitlements,
} from './workspaceEntitlements'

describe('workspaceEntitlements', () => {
  it('defines strictly increasing limits across free, pro, and max tiers', () => {
    const free = WORKSPACE_TIER_ENTITLEMENTS.free
    const pro = WORKSPACE_TIER_ENTITLEMENTS.pro
    const max = WORKSPACE_TIER_ENTITLEMENTS.max

    expect(free.maxCustomSubjects).toBe(6)
    expect(free.maxCustomSubjects).toBeLessThan(pro.maxCustomSubjects)
    expect(pro.maxCustomSubjects).toBeLessThan(max.maxCustomSubjects)
    expect(free.maxProfiles).toBeLessThan(pro.maxProfiles)
    expect(pro.maxProfiles).toBeLessThan(max.maxProfiles)
    expect(free.monthlyAiCredits).toBeLessThan(pro.monthlyAiCredits)
    expect(pro.monthlyAiCredits).toBeLessThan(max.monthlyAiCredits)
    expect(free.cloudSyncWorkspaceConfig).toBe(true)
    expect(pro.cloudSyncWorkspaceConfig).toBe(true)
    expect(max.cloudSyncWorkspaceConfig).toBe(true)
    expect(free.configVersionHistory).toBe(false)
    expect(pro.configVersionHistory).toBe(false)
    expect(max.configVersionHistory).toBe(false)
  })

  it('falls back safely to free tier for unknown inputs', () => {
    expect(getWorkspaceEntitlements('enterprise')).toEqual(WORKSPACE_TIER_ENTITLEMENTS.free)
    expect(getWorkspaceEntitlements(undefined)).toEqual(WORKSPACE_TIER_ENTITLEMENTS.free)
    expect(getWorkspaceEntitlements('pro')).toEqual(WORKSPACE_TIER_ENTITLEMENTS.pro)
  })

  it('computes remaining capacity safely for limit checks', () => {
    expect(checkEntitlementLimit(3, 4)).toEqual({
      allowed: true,
      current: 3,
      limit: 4,
      remaining: 1,
    })
    expect(checkEntitlementLimit(4, 4)).toEqual({
      allowed: false,
      current: 4,
      limit: 4,
      remaining: 0,
    })
    expect(checkEntitlementLimit(10, 4)).toEqual({
      allowed: false,
      current: 10,
      limit: 4,
      remaining: 0,
    })
  })
})
