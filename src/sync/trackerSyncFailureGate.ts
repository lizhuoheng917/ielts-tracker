/**
 * Shared client-side retry gate for tracker sync streams.
 *
 * A retired server device makes tracker_pull_sync return
 * TRACKER_SNAPSHOT_REQUIRED (40001). Without a shared gate, every focus,
 * visibility, online or local-change trigger immediately retried and could
 * saturate the browser CPU/network. This gate applies exponential backoff with
 * full jitter, opens a 15 minute circuit breaker after five consecutive
 * failures, allows exactly one half-open probe after the breaker cools down and
 * resets everything after a successful attempt.
 */

export const TRACKER_SYNC_RETRY_BASE_DELAY_MS = 5_000
export const TRACKER_SYNC_RETRY_MAX_DELAY_MS = 5 * 60_000
export const TRACKER_SYNC_BREAKER_FAILURE_THRESHOLD = 5
export const TRACKER_SYNC_BREAKER_OPEN_MS = 15 * 60_000
export const TRACKER_SYNC_DEVICE_ROTATION_WINDOW_MS = 60 * 60_000

export interface TrackerSyncFailureGateState {
  failureCount: number
  nextAttemptAt: number | null
  circuitOpenUntil: number | null
}

export type TrackerSyncFailureGateReason =
  | 'backoff'
  | 'circuit_open'
  | 'half_open_probe_in_flight'
  | null

export interface TrackerSyncFailureGateDecision {
  allowed: boolean
  probe: boolean
  retryAfterMs: number
  reason: TrackerSyncFailureGateReason
}

export interface TrackerSyncFailureGateOptions {
  state?: unknown
  random?: () => number
}

function isNonNegativeSafeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

export function createTrackerSyncFailureGateState(): TrackerSyncFailureGateState {
  return {
    failureCount: 0,
    nextAttemptAt: null,
    circuitOpenUntil: null,
  }
}

/** Missing fields come from older persisted states and default to zero. */
export function parseTrackerSyncFailureGateState(value: unknown): TrackerSyncFailureGateState {
  if (value === undefined || value === null) return createTrackerSyncFailureGateState()
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Tracker sync failure gate state must be an object.')
  }
  const record = value as Record<string, unknown>
  const failureCount = record.failureCount === undefined ? 0 : record.failureCount
  if (!isNonNegativeSafeInteger(failureCount)) {
    throw new Error('Tracker sync failure gate failureCount is invalid.')
  }
  const nextAttemptAt = record.nextAttemptAt === undefined || record.nextAttemptAt === null
    ? null
    : record.nextAttemptAt
  if (nextAttemptAt !== null && !isNonNegativeSafeInteger(nextAttemptAt)) {
    throw new Error('Tracker sync failure gate nextAttemptAt is invalid.')
  }
  const circuitOpenUntil = record.circuitOpenUntil === undefined || record.circuitOpenUntil === null
    ? null
    : record.circuitOpenUntil
  if (circuitOpenUntil !== null && !isNonNegativeSafeInteger(circuitOpenUntil)) {
    throw new Error('Tracker sync failure gate circuitOpenUntil is invalid.')
  }
  return { failureCount, nextAttemptAt, circuitOpenUntil }
}

/**
 * Full jitter: the upper bound doubles from 5s and caps at 5min, then a
 * uniform sample in (0, upperBound] is returned. An injected deterministic
 * `random` keeps tests reproducible.
 */
export function computeTrackerSyncFullJitterDelay(
  failureCount: number,
  random: () => number = Math.random,
): number {
  const exponent = Math.max(0, failureCount - 1)
  const upperBound = Math.min(
    TRACKER_SYNC_RETRY_MAX_DELAY_MS,
    TRACKER_SYNC_RETRY_BASE_DELAY_MS * 2 ** exponent,
  )
  const sample = Math.min(1, Math.max(0, random()))
  return Math.max(1, Math.floor(upperBound * sample))
}

export function canRotateTrackerSyncDevice(
  lastRotationAt: number | null,
  nowMs: number,
): boolean {
  return lastRotationAt === null
    || nowMs - lastRotationAt >= TRACKER_SYNC_DEVICE_ROTATION_WINDOW_MS
}

export class TrackerSyncFailureGate {
  private state: TrackerSyncFailureGateState
  private readonly random: () => number
  private probeInFlight = false

  constructor(options: TrackerSyncFailureGateOptions = {}) {
    this.state = parseTrackerSyncFailureGateState(options.state)
    this.random = options.random ?? Math.random
  }

  getState(): TrackerSyncFailureGateState {
    return { ...this.state }
  }

  setState(value: unknown): void {
    this.state = parseTrackerSyncFailureGateState(value)
    this.probeInFlight = false
  }

  hasPendingFailure(): boolean {
    return this.state.failureCount > 0
      || this.state.nextAttemptAt !== null
      || this.state.circuitOpenUntil !== null
  }

  /** Read-only check used by UI/browser triggers before calling flush(). */
  check(nowMs: number): TrackerSyncFailureGateDecision {
    if (this.state.circuitOpenUntil !== null) {
      if (nowMs < this.state.circuitOpenUntil) {
        return {
          allowed: false,
          probe: false,
          retryAfterMs: this.state.circuitOpenUntil - nowMs,
          reason: 'circuit_open',
        }
      }
      if (this.probeInFlight) {
        return {
          allowed: false,
          probe: false,
          retryAfterMs: 0,
          reason: 'half_open_probe_in_flight',
        }
      }
      return { allowed: true, probe: true, retryAfterMs: 0, reason: null }
    }
    if (this.state.nextAttemptAt !== null && nowMs < this.state.nextAttemptAt) {
      return {
        allowed: false,
        probe: false,
        retryAfterMs: this.state.nextAttemptAt - nowMs,
        reason: 'backoff',
      }
    }
    return { allowed: true, probe: false, retryAfterMs: 0, reason: null }
  }

  /** Consumes the single half-open probe when the breaker has cooled down. */
  canAttempt(nowMs: number): TrackerSyncFailureGateDecision {
    const decision = this.check(nowMs)
    if (decision.allowed && decision.probe) this.probeInFlight = true
    return decision
  }

  releaseProbe(): void {
    this.probeInFlight = false
  }

  recordFailure(nowMs: number): TrackerSyncFailureGateState {
    this.probeInFlight = false
    const halfOpenProbeFailed = this.state.circuitOpenUntil !== null
      && nowMs >= this.state.circuitOpenUntil
    const failureCount = this.state.failureCount + 1
    if (
      halfOpenProbeFailed
      || failureCount >= TRACKER_SYNC_BREAKER_FAILURE_THRESHOLD
    ) {
      const openUntil = nowMs + TRACKER_SYNC_BREAKER_OPEN_MS
      this.state = {
        failureCount: Math.max(failureCount, TRACKER_SYNC_BREAKER_FAILURE_THRESHOLD),
        nextAttemptAt: openUntil,
        circuitOpenUntil: openUntil,
      }
      return this.getState()
    }
    const delay = computeTrackerSyncFullJitterDelay(failureCount, this.random)
    this.state = {
      failureCount,
      nextAttemptAt: nowMs + delay,
      circuitOpenUntil: null,
    }
    return this.getState()
  }

  /** Respects server-issued rate limiting without advancing circuit failure count. */
  recordRateLimit(nowMs: number, retryAfterSeconds: number): TrackerSyncFailureGateState {
    this.probeInFlight = false
    const delayMs = Math.max(
      1_000,
      Math.min(
        TRACKER_SYNC_RETRY_MAX_DELAY_MS,
        Math.max(1, Math.ceil(retryAfterSeconds)) * 1_000,
      ),
    )
    const nextAttemptAt = Math.max(this.state.nextAttemptAt ?? 0, nowMs + delayMs)
    this.state = {
      ...this.state,
      nextAttemptAt,
    }
    return this.getState()
  }

  /** Opens the breaker immediately, e.g. when device rotation is rate-limited. */
  tripCircuit(nowMs: number): TrackerSyncFailureGateState {
    this.probeInFlight = false
    const openUntil = nowMs + TRACKER_SYNC_BREAKER_OPEN_MS
    this.state = {
      failureCount: Math.max(this.state.failureCount, TRACKER_SYNC_BREAKER_FAILURE_THRESHOLD),
      nextAttemptAt: openUntil,
      circuitOpenUntil: openUntil,
    }
    return this.getState()
  }

  recordSuccess(): TrackerSyncFailureGateState {
    this.probeInFlight = false
    this.state = createTrackerSyncFailureGateState()
    return this.getState()
  }
}