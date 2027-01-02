import { describe, expect, it, vi } from 'vitest'

import { mapAiGatewayHttpStatus, resolveVerifiedIdentityWithRefresh } from './managedGateway'

describe('managed AI gateway error state', () => {
  it('preserves a server-declared unknown outcome instead of flattening it into a normal failure', () => {
    expect(mapAiGatewayHttpStatus(503, {
      code: 'generation_outcome_unknown',
      outcomeUnknown: true,
    })).toMatchObject({
      code: 'SERVICE_UNAVAILABLE',
      outcomeUnknown: true,
    })
  })

  it('shows a definitive generation failure without pretending the provider did not respond', () => {
    expect(mapAiGatewayHttpStatus(502, {
      code: 'generation_failed',
      outcomeUnknown: false,
    })).toMatchObject({
      code: 'INVALID_RESPONSE',
      message: '本次 AI 未生成可用结果，未保存且未计入额度。请重试。',
      retryable: true,
      outcomeUnknown: false,
    })
  })

  it('surfaces recognition and vision-route failures as definitive refunded deep-analysis results', () => {
    expect(mapAiGatewayHttpStatus(422, {
      code: 'prompt_recognition_failed',
      outcomeUnknown: false,
    })).toMatchObject({
      code: 'PROMPT_RECOGNITION_FAILED',
      message: expect.stringMatching(/识别.*未计入 2 个额度单位/),
      retryable: false,
      outcomeUnknown: false,
    })
    expect(mapAiGatewayHttpStatus(503, {
      code: 'vision_route_unavailable',
      outcomeUnknown: false,
    })).toMatchObject({
      code: 'SERVICE_UNAVAILABLE',
      message: expect.stringMatching(/不支持.*未计入 2 个额度单位/),
      retryable: false,
      outcomeUnknown: false,
    })
  })

  it('maps origin_not_allowed clearly instead of reporting a generic account restriction', () => {
    expect(mapAiGatewayHttpStatus(403, {
      code: 'origin_not_allowed',
      outcomeUnknown: false,
    })).toMatchObject({
      code: 'FORBIDDEN',
      message: expect.stringMatching(/来源未获 AI 服务许可/),
      retryable: false,
    })
  })
})

describe('resolveVerifiedIdentityWithRefresh', () => {
  it('refreshes proactively when the session token is near expiry', async () => {
    const nowMs = 1_700_000_000_000
    const refreshSession = vi.fn().mockResolvedValue({
      data: { session: { access_token: 'fresh-token' } },
      error: null,
    })
    const getUser = vi.fn().mockResolvedValue({
      data: { user: { id: 'user-123' } },
      error: null,
    })
    const identity = await resolveVerifiedIdentityWithRefresh({
      getSession: vi.fn().mockResolvedValue({
        data: { session: { access_token: 'expiring-token', expires_at: 1_700_000_030 } },
        error: null,
      }),
      refreshSession,
      getUser,
    }, nowMs)

    expect(refreshSession).toHaveBeenCalledTimes(1)
    expect(getUser).toHaveBeenCalledWith('fresh-token')
    expect(identity).toEqual({ accountUserId: 'user-123', accessToken: 'fresh-token' })
  })

  it('retries once after refreshing when getUser rejects an expired token with 401', async () => {
    const nowMs = 1_700_000_000_000
    const refreshSession = vi.fn().mockResolvedValue({
      data: { session: { access_token: 'refreshed-token' } },
      error: null,
    })
    const getUser = vi.fn()
      .mockResolvedValueOnce({ data: { user: null }, error: { status: 401 } })
      .mockResolvedValueOnce({ data: { user: { id: 'user-456' } }, error: null })

    const identity = await resolveVerifiedIdentityWithRefresh({
      getSession: vi.fn().mockResolvedValue({
        data: { session: { access_token: 'stale-token', expires_at: 1_700_000_600 } },
        error: null,
      }),
      refreshSession,
      getUser,
    }, nowMs)

    expect(refreshSession).toHaveBeenCalledTimes(1)
    expect(getUser).toHaveBeenNthCalledWith(1, 'stale-token')
    expect(getUser).toHaveBeenNthCalledWith(2, 'refreshed-token')
    expect(identity).toEqual({ accountUserId: 'user-456', accessToken: 'refreshed-token' })
  })
})
