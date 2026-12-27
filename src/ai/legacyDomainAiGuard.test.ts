import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  DEFAULT_AI_PRIVACY_PREFERENCES,
} from '@/stores/aiPrivacyStore'
import {
  LEGACY_DOMAIN_MIGRATION_SESSION_KEY,
  TRACKER_LEGACY_DOMAIN_MIGRATION,
  rememberLegacyDomainMigrationDismissal,
  shouldShowLegacyDomainMigration,
  subscribeLegacyDomainMigrationPrompt,
  type LegacyDomainMigrationPrompt,
} from '@/migration/legacyDomainMigration'
import type { AiGateway, AiGatewayRequest } from './gateway'
import { AiGatewayError } from './gateway'
import { buildLearningContextSnapshot, type LearningContextSource } from './learningContext'
import {
  ManagedAiGateway,
  type ManagedAiGatewayTransport,
} from './managedGateway'
import { executeReadOnlyAi } from './readOnlyExecution'

const NOW = new Date('2026-08-01T04:00:00.000Z')
const ACCOUNT_ID = '123e4567-e89b-42d3-a456-426614174001'

function emptySource(): LearningContextSource {
  return {
    wordRecords: [],
    practiceRecords: [],
    timerRecords: [],
    plans: [],
    planExecutions: [],
    diaryEntries: [],
    aiArtifacts: [],
    streak: { currentStreak: 0, longestStreak: 0, heatmapData: {} },
    achievement: { totalXP: 0, level: 1, levelName: '雅思新手' },
  }
}

function request() {
  return {
    purpose: 'daily_suggestion' as const,
    snapshot: buildLearningContextSnapshot(emptySource(), {
      purpose: 'daily_suggestion',
      rangeDays: 30,
      privacy: DEFAULT_AI_PRIVACY_PREFERENCES,
      now: NOW,
      createId: () => 'snapshot-suggestion',
    }),
    userInput: '生成建议',
  }
}

function dailySuggestionContent() {
  return {
    schemaVersion: 2 as const,
    kind: 'daily_suggestion' as const,
    headline: '从一次短练习开始',
    summary: '当前记录不足，今天先建立一条可比较的学习基线。',
    focus: {
      title: '完成一次听力练习',
      reason: '用真实记录建立后续分析基线。',
      estimatedMinutes: 20,
    },
    actions: [{
      title: '听力基线练习',
      detail: '完成 20 分钟听力并记录结果。',
      category: 'listening' as const,
      estimatedMinutes: 20,
    }],
    evidence: ['快照中尚无学习记录。'],
    limitations: ['数据不足以判断薄弱项。'],
  }
}

function successResponse(gatewayRequest: AiGatewayRequest) {
  const timestamp = NOW.toISOString()
  return {
    ok: true,
    run: {
      runId: 'run-1',
      requestId: gatewayRequest.requestId,
      productId: 'tracker',
      purpose: gatewayRequest.purpose,
      status: 'succeeded',
      idempotencyKey: gatewayRequest.idempotencyKey,
      snapshotId: gatewayRequest.snapshot.snapshotId,
      contextHash: gatewayRequest.snapshot.contextHash,
      createdAt: timestamp,
      completedAt: timestamp,
    },
    artifact: {
      schemaVersion: 1,
      outputSchemaVersion: 2,
      artifactId: 'artifact-1',
      runId: 'run-1',
      kind: gatewayRequest.purpose,
      status: 'final',
      content: dailySuggestionContent(),
      createdAt: timestamp,
      dataAsOf: gatewayRequest.snapshot.dataAsOf,
      contextHash: gatewayRequest.snapshot.contextHash,
    },
    warnings: [],
  }
}

function fakeTransport(): ManagedAiGatewayTransport {
  return {
    getVerifiedIdentity: vi.fn(async () => ({ accountUserId: ACCOUNT_ID, accessToken: 'test-token' })),
    invoke: vi.fn(async (_name, options) => ({
      data: successResponse(options.body as unknown as AiGatewayRequest),
      error: null,
    })),
  }
}

function memoryStorage(values: Record<string, string> = {}) {
  const store = new Map(Object.entries(values))
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { store.set(key, value) },
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('legacy-domain AI gateway guard', () => {
  it('blocks the unified gateway entry on the legacy Tracker hostname without calling the transport', async () => {
    const target = TRACKER_LEGACY_DOMAIN_MIGRATION
    const storage = memoryStorage({
      [LEGACY_DOMAIN_MIGRATION_SESSION_KEY]: target.legacyHostname,
    })
    rememberLegacyDomainMigrationDismissal(target, storage)
    expect(shouldShowLegacyDomainMigration({ hostname: target.legacyHostname }, storage)).toBeNull()

    const events: LegacyDomainMigrationPrompt[] = []
    const unsubscribe = subscribeLegacyDomainMigrationPrompt(prompt => events.push(prompt))
    const transport = fakeTransport()
    const inspectDataBinding = vi.fn(() => ({
      status: 'bound' as const,
      confirmedAt: NOW.toISOString(),
    }))
    const gateway = new ManagedAiGateway({
      transport,
      inspectDataBinding,
      now: () => NOW,
      hostname: () => target.legacyHostname,
    })

    await expect(executeReadOnlyAi(request(), {
      managedGateway: gateway,
      hostname: () => target.legacyHostname,
    })).rejects.toMatchObject({
      code: 'CANCELLED',
      retryable: false,
      outcomeUnknown: false,
      message: expect.stringContaining('tracker.zhuoheng.me'),
    })
    unsubscribe()

    expect(transport.getVerifiedIdentity).not.toHaveBeenCalled()
    expect(transport.invoke).not.toHaveBeenCalled()
    expect(inspectDataBinding).not.toHaveBeenCalled()
    expect(events).toEqual([{ target, reason: 'ai-blocked' }])
  })

  it('also blocks direct ManagedAiGateway.execute calls and uses window.location by default', async () => {
    vi.stubGlobal('window', {
      location: { hostname: TRACKER_LEGACY_DOMAIN_MIGRATION.legacyHostname },
    })
    const events: LegacyDomainMigrationPrompt[] = []
    const unsubscribe = subscribeLegacyDomainMigrationPrompt(prompt => events.push(prompt))
    const transport = fakeTransport()
    const gateway = new ManagedAiGateway({
      transport,
      inspectDataBinding: () => ({ status: 'bound', confirmedAt: NOW.toISOString() }),
      now: () => NOW,
    })

    await expect(gateway.execute({
      requestId: '123e4567-e89b-42d3-a456-426614174000',
      idempotencyKey: 'idempotency-legacy-direct',
      ...request(),
    })).rejects.toMatchObject({
      code: 'CANCELLED',
      retryable: false,
    })
    unsubscribe()

    expect(transport.getVerifiedIdentity).not.toHaveBeenCalled()
    expect(transport.invoke).not.toHaveBeenCalled()
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({
      target: TRACKER_LEGACY_DOMAIN_MIGRATION,
      reason: 'ai-blocked',
    })
  })

  it('keeps the normal AI path intact on the new domain, localhost and staging hosts', async () => {
    for (const hostname of [
      'tracker.zhuoheng.me',
      'localhost',
      'lexi-ielts-staging.pages.dev',
      'preview.ielts-tracker-6km.pages.dev',
      'ielts-tracker-6km.pages.dev.evil.example',
    ]) {
      const events: LegacyDomainMigrationPrompt[] = []
      const unsubscribe = subscribeLegacyDomainMigrationPrompt(prompt => events.push(prompt))
      const transport = fakeTransport()
      const gateway = new ManagedAiGateway({
        transport,
        inspectDataBinding: () => ({ status: 'bound', confirmedAt: NOW.toISOString() }),
        now: () => NOW,
        hostname: () => hostname,
      })

      const result = await executeReadOnlyAi(request(), {
        managedGateway: gateway,
        hostname: () => hostname,
        createId: () => '123e4567-e89b-42d3-a456-426614174002',
      })
      unsubscribe()

      expect(result).toMatchObject({
        source: 'managed',
        content: { kind: 'daily_suggestion' },
      })
      expect(transport.getVerifiedIdentity).toHaveBeenCalledOnce()
      expect(transport.invoke).toHaveBeenCalledWith(
        'lexi-ai-gateway',
        expect.objectContaining({ body: expect.any(Object) }),
        'test-token',
      )
      expect(events).toHaveLength(0)
    }
  })

  it('blocks executeReadOnlyAi before a custom gateway can be called on the legacy host', async () => {
    const managedGateway: AiGateway = {
      execute: vi.fn(),
    }
    const events: LegacyDomainMigrationPrompt[] = []
    const unsubscribe = subscribeLegacyDomainMigrationPrompt(prompt => events.push(prompt))

    await expect(executeReadOnlyAi(request(), {
      managedGateway,
      hostname: () => TRACKER_LEGACY_DOMAIN_MIGRATION.legacyHostname,
    })).rejects.toBeInstanceOf(AiGatewayError)
    unsubscribe()

    expect(managedGateway.execute).not.toHaveBeenCalled()
    expect(events).toEqual([{
      target: TRACKER_LEGACY_DOMAIN_MIGRATION,
      reason: 'ai-blocked',
    }])
  })
})