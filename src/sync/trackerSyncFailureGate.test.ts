import { describe, expect, it } from 'vitest'

import {
  canRotateTrackerSyncDevice,
  computeTrackerSyncFullJitterDelay,
  createTrackerSyncFailureGateState,
  parseTrackerSyncFailureGateState,
  TrackerSyncFailureGate,
  TRACKER_SYNC_BREAKER_FAILURE_THRESHOLD,
  TRACKER_SYNC_BREAKER_OPEN_MS,
  TRACKER_SYNC_DEVICE_ROTATION_WINDOW_MS,
  TRACKER_SYNC_RETRY_BASE_DELAY_MS,
  TRACKER_SYNC_RETRY_MAX_DELAY_MS,
} from '@/sync/trackerSyncFailureGate'

const t0 = 1_800_000_000_000

describe('Tracker sync shared failure gate', () => {
  it('grows the backoff upper bound 5s -> 10s -> 20s -> 40s and caps at 5min', () => {
    expect(TRACKER_SYNC_RETRY_BASE_DELAY_MS).toBe(5_000)
    expect(TRACKER_SYNC_RETRY_MAX_DELAY_MS).toBe(300_000)
    const max = () => 1
    expect(computeTrackerSyncFullJitterDelay(1, max)).toBe(5_000)
    expect(computeTrackerSyncFullJitterDelay(2, max)).toBe(10_000)
    expect(computeTrackerSyncFullJitterDelay(3, max)).toBe(20_000)
    expect(computeTrackerSyncFullJitterDelay(4, max)).toBe(40_000)
    expect(computeTrackerSyncFullJitterDelay(5, max)).toBe(80_000)
    expect(computeTrackerSyncFullJitterDelay(6, max)).toBe(160_000)
    expect(computeTrackerSyncFullJitterDelay(7, max)).toBe(300_000)
    expect(computeTrackerSyncFullJitterDelay(20, max)).toBe(300_000)
  })

  it('applies full jitter so each delay is bounded by the exponential ceiling', () => {
    expect(computeTrackerSyncFullJitterDelay(4, () => 0.5)).toBe(20_000)
    expect(computeTrackerSyncFullJitterDelay(4, () => 0)).toBe(1)
    const sample = computeTrackerSyncFullJitterDelay(4, () => 0.123)
    expect(sample).toBeGreaterThan(0)
    expect(sample).toBeLessThanOrEqual(40_000)
  })

  it('opens a 15 minute circuit after five consecutive failures and resets on success', () => {
    const gate = new TrackerSyncFailureGate({ random: () => 1 })
    let now = t0
    for (let attempt = 1; attempt < TRACKER_SYNC_BREAKER_FAILURE_THRESHOLD; attempt += 1) {
      const state = gate.recordFailure(now)
      expect(state.circuitOpenUntil).toBeNull()
      now = state.nextAttemptAt!
      expect(gate.check(now - 1).allowed).toBe(false)
      expect(gate.check(now).allowed).toBe(true)
    }
    const opened = gate.recordFailure(now)
    expect(opened.failureCount).toBe(TRACKER_SYNC_BREAKER_FAILURE_THRESHOLD)
    expect(opened.circuitOpenUntil).toBe(now + TRACKER_SYNC_BREAKER_OPEN_MS)
    expect(opened.nextAttemptAt).toBe(now + TRACKER_SYNC_BREAKER_OPEN_MS)
    expect(gate.check(now + TRACKER_SYNC_BREAKER_OPEN_MS - 1)).toMatchObject({
      allowed: false,
      reason: 'circuit_open',
    })

    const reset = gate.recordSuccess()
    expect(reset).toEqual(createTrackerSyncFailureGateState())
    expect(gate.check(now).allowed).toBe(true)
  })

  it('allows exactly one half-open probe and re-opens the breaker if it fails', () => {
    const gate = new TrackerSyncFailureGate({ random: () => 1 })
    let now = t0
    for (let index = 0; index < TRACKER_SYNC_BREAKER_FAILURE_THRESHOLD; index += 1) {
      gate.recordFailure(now)
    }
    now += TRACKER_SYNC_BREAKER_OPEN_MS

    const probe = gate.canAttempt(now)
    expect(probe).toMatchObject({ allowed: true, probe: true })
    expect(gate.canAttempt(now)).toMatchObject({
      allowed: false,
      reason: 'half_open_probe_in_flight',
    })
    expect(gate.check(now).allowed).toBe(false)

    const reopened = gate.recordFailure(now)
    expect(reopened.circuitOpenUntil).toBe(now + TRACKER_SYNC_BREAKER_OPEN_MS)
    expect(gate.check(now + TRACKER_SYNC_BREAKER_OPEN_MS - 1).allowed).toBe(false)

    now += TRACKER_SYNC_BREAKER_OPEN_MS
    expect(gate.canAttempt(now).allowed).toBe(true)
    expect(gate.recordSuccess()).toEqual(createTrackerSyncFailureGateState())
  })

  it('trips the breaker immediately for rate-limited errors', () => {
    const gate = new TrackerSyncFailureGate({ random: () => 1 })
    const tripped = gate.tripCircuit(t0)
    expect(tripped.failureCount).toBe(TRACKER_SYNC_BREAKER_FAILURE_THRESHOLD)
    expect(tripped.circuitOpenUntil).toBe(t0 + TRACKER_SYNC_BREAKER_OPEN_MS)
    expect(gate.check(t0 + TRACKER_SYNC_BREAKER_OPEN_MS).allowed).toBe(true)
  })

  it('defaults missing persisted gate fields to zero and validates present fields', () => {
    expect(parseTrackerSyncFailureGateState(undefined)).toEqual(createTrackerSyncFailureGateState())
    expect(parseTrackerSyncFailureGateState(null)).toEqual(createTrackerSyncFailureGateState())
    expect(parseTrackerSyncFailureGateState({})).toEqual({
      failureCount: 0,
      nextAttemptAt: null,
      circuitOpenUntil: null,
    })
    const persisted = {
      failureCount: 3,
      nextAttemptAt: t0 + 20_000,
      circuitOpenUntil: null,
    }
    expect(parseTrackerSyncFailureGateState(persisted)).toEqual(persisted)
    expect(() => parseTrackerSyncFailureGateState({ failureCount: -1 })).toThrow()
    expect(() => parseTrackerSyncFailureGateState({ nextAttemptAt: 'soon' })).toThrow()
  })

  it('rate-limits device rotation to once per hour', () => {
    expect(canRotateTrackerSyncDevice(null, t0)).toBe(true)
    expect(canRotateTrackerSyncDevice(t0, t0 + TRACKER_SYNC_DEVICE_ROTATION_WINDOW_MS - 1)).toBe(false)
    expect(canRotateTrackerSyncDevice(t0, t0 + TRACKER_SYNC_DEVICE_ROTATION_WINDOW_MS)).toBe(true)
  })
})