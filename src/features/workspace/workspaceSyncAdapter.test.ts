import { describe, expect, it, vi } from 'vitest'

import { createWorkspaceConfigFromPreset } from './workspaceConfig'
import {
  createDebouncedSyncScheduler,
  createWorkspaceConfigEnvelope,
  parseWorkspaceConfigEnvelope,
  resolveWorkspaceConfigConflict,
} from './workspaceSyncAdapter'

describe('workspaceSyncAdapter', () => {
  it('validates sync envelopes and ignores malformed payloads', () => {
    const envelope = createWorkspaceConfigEnvelope(
      createWorkspaceConfigFromPreset('kaoyan'),
      '2026-12-30T10:00:00.000Z',
    )
    expect(parseWorkspaceConfigEnvelope(envelope)).toEqual(envelope)
    expect(parseWorkspaceConfigEnvelope({ schemaVersion: 2, updatedAt: '2026-12-30T10:00:00.000Z', config: {} })).toBeNull()
    expect(parseWorkspaceConfigEnvelope({ schemaVersion: 1, updatedAt: 'not-a-date', config: {} })).toBeNull()
  })

  it('resolves LWW conflicts deterministically and favors remote on ties', () => {
    const older = createWorkspaceConfigEnvelope(createWorkspaceConfigFromPreset('ielts'), '2026-12-30T10:00:00.000Z')
    const newer = createWorkspaceConfigEnvelope(createWorkspaceConfigFromPreset('kaoyan'), '2026-12-30T10:05:00.000Z')
    const tieRemote = createWorkspaceConfigEnvelope(createWorkspaceConfigFromPreset('general'), '2026-12-30T10:05:00.000Z')

    expect(resolveWorkspaceConfigConflict(older, newer)).toEqual({ winner: 'remote', envelope: newer })
    expect(resolveWorkspaceConfigConflict(newer, older)).toEqual({ winner: 'local', envelope: newer })
    expect(resolveWorkspaceConfigConflict(newer, tieRemote)).toEqual({ winner: 'remote', envelope: tieRemote })
    expect(resolveWorkspaceConfigConflict(null, null)).toEqual({ winner: 'none', envelope: null })
  })

  it('coalesces rapid edits into a single debounced flush', async () => {
    vi.useFakeTimers()
    try {
      const flush = vi.fn()
      const scheduler = createDebouncedSyncScheduler<string>(flush, 3_000)

      scheduler.schedule('a')
      vi.advanceTimersByTime(1_000)
      scheduler.schedule('ab')
      vi.advanceTimersByTime(1_000)
      scheduler.schedule('abc')
      expect(flush).not.toHaveBeenCalled()
      expect(scheduler.hasPending()).toBe(true)

      await vi.advanceTimersByTimeAsync(3_000)
      expect(flush).toHaveBeenCalledTimes(1)
      expect(flush).toHaveBeenCalledWith('abc')
      expect(scheduler.hasPending()).toBe(false)

      scheduler.schedule('cancelled')
      scheduler.cancel()
      await vi.advanceTimersByTimeAsync(5_000)
      expect(flush).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })
})
