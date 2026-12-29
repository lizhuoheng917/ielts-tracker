import type { LexiWordsPlanningContextV1 } from '@/contracts/lexiCrossProduct'
import { loadWordsPlanningContext } from '@/features/words-planning/wordsPlanningContext'

export const WORDS_PROGRESS_CACHE_TTL_MS = 30_000
export const WORDS_PROGRESS_FOCUS_THROTTLE_MS = 5_000
const MAX_CACHE_ENTRIES = 8

type CacheEntry = {
  fetchedAt: number
  context: LexiWordsPlanningContextV1
}

export type CachedWordsExecutionProgress = {
  context: LexiWordsPlanningContextV1
  isFresh: boolean
}

export type WordsPlanningContextLoader = (
  userId: string,
  targetDate: string,
  timeZone: string,
) => Promise<LexiWordsPlanningContextV1>

const progressCache = new Map<string, CacheEntry>()
const inFlightRequests = new Map<string, Promise<LexiWordsPlanningContextV1>>()
const requestVersions = new Map<string, number>()

export function wordsExecutionProgressCacheKey(
  userId: string,
  targetDate: string,
  timeZone: string,
): string {
  return `${userId}:${targetDate}:${timeZone}`
}

function trimCache() {
  while (progressCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = progressCache.keys().next().value
    if (typeof oldestKey !== 'string') return
    progressCache.delete(oldestKey)
  }
}

export function readCachedWordsExecutionProgress(
  userId: string | null,
  targetDate: string,
  timeZone: string,
  now: number = Date.now(),
): CachedWordsExecutionProgress | null {
  if (!userId) return null
  const key = wordsExecutionProgressCacheKey(userId, targetDate, timeZone)
  const entry = progressCache.get(key)
  if (!entry) return null
  return {
    context: entry.context,
    isFresh: now - entry.fetchedAt < WORDS_PROGRESS_CACHE_TTL_MS,
  }
}

export function fetchWordsExecutionProgress(input: {
  userId: string
  targetDate: string
  timeZone: string
  force?: boolean
  loader?: WordsPlanningContextLoader
  now?: () => number
}): Promise<LexiWordsPlanningContextV1> {
  const {
    userId,
    targetDate,
    timeZone,
    force = false,
    loader = loadWordsPlanningContext,
    now = Date.now,
  } = input
  const key = wordsExecutionProgressCacheKey(userId, targetDate, timeZone)

  if (!force) {
    const cached = readCachedWordsExecutionProgress(userId, targetDate, timeZone, now())
    if (cached?.isFresh) {
      return Promise.resolve(cached.context)
    }
    const existing = inFlightRequests.get(key)
    if (existing) {
      return existing
    }
  }

  const version = (requestVersions.get(key) ?? 0) + 1
  requestVersions.set(key, version)

  const request = loader(userId, targetDate, timeZone)
    .then((context) => {
      if (requestVersions.get(key) === version) {
        progressCache.delete(key)
        progressCache.set(key, { fetchedAt: now(), context })
        trimCache()
      }
      return context
    })
    .finally(() => {
      if (inFlightRequests.get(key) === request) {
        inFlightRequests.delete(key)
      }
    })

  inFlightRequests.set(key, request)
  return request
}

export function clearWordsExecutionProgressCache() {
  progressCache.clear()
  inFlightRequests.clear()
  requestVersions.clear()
}
