import { beforeEach, describe, expect, it, vi } from 'vitest'

import { createWordsPlanningContextPreview } from '@/features/words-planning/wordsPlanningContext'
import {
  WORDS_PROGRESS_CACHE_TTL_MS,
  clearWordsExecutionProgressCache,
  fetchWordsExecutionProgress,
  readCachedWordsExecutionProgress,
} from './wordsExecutionProgressCache'

const targetDate = '2026-12-29'
const timeZone = 'Asia/Shanghai'

describe('wordsExecutionProgressCache', () => {
  beforeEach(() => {
    clearWordsExecutionProgressCache()
  })

  it('returns fresh cached progress without invoking the loader again', async () => {
    let clock = 1_000
    const preview = createWordsPlanningContextPreview(targetDate, timeZone)
    const loader = vi.fn(async () => preview)

    const first = await fetchWordsExecutionProgress({
      userId: 'user-1',
      targetDate,
      timeZone,
      loader,
      now: () => clock,
    })
    clock += 5_000
    const second = await fetchWordsExecutionProgress({
      userId: 'user-1',
      targetDate,
      timeZone,
      loader,
      now: () => clock,
    })

    expect(first).toEqual(preview)
    expect(second).toEqual(preview)
    expect(loader).toHaveBeenCalledTimes(1)
    expect(readCachedWordsExecutionProgress('user-1', targetDate, timeZone, clock)).toEqual({
      context: preview,
      isFresh: true,
    })
  })

  it('marks cache stale after TTL and refetches on next load', async () => {
    let clock = 1_000
    const firstValue = createWordsPlanningContextPreview(targetDate, timeZone)
    const secondValue = {
      ...firstValue,
      targetDay: { ...firstValue.targetDay, completedNewWords: 9 },
    }
    const loader = vi
      .fn()
      .mockResolvedValueOnce(firstValue)
      .mockResolvedValueOnce(secondValue)

    await fetchWordsExecutionProgress({
      userId: 'user-1',
      targetDate,
      timeZone,
      loader,
      now: () => clock,
    })

    clock += WORDS_PROGRESS_CACHE_TTL_MS + 1
    expect(readCachedWordsExecutionProgress('user-1', targetDate, timeZone, clock)).toEqual({
      context: firstValue,
      isFresh: false,
    })

    const refreshed = await fetchWordsExecutionProgress({
      userId: 'user-1',
      targetDate,
      timeZone,
      loader,
      now: () => clock,
    })
    expect(refreshed).toEqual(secondValue)
    expect(loader).toHaveBeenCalledTimes(2)
  })

  it('deduplicates concurrent in-flight requests for the same key', async () => {
    const preview = createWordsPlanningContextPreview(targetDate, timeZone)
    let resolveRequest!: (value: typeof preview) => void
    const loader = vi.fn(() => new Promise<typeof preview>((resolve) => {
      resolveRequest = resolve
    }))

    const p1 = fetchWordsExecutionProgress({ userId: 'user-1', targetDate, timeZone, loader })
    const p2 = fetchWordsExecutionProgress({ userId: 'user-1', targetDate, timeZone, loader })

    expect(loader).toHaveBeenCalledTimes(1)
    resolveRequest(preview)

    await expect(Promise.all([p1, p2])).resolves.toEqual([preview, preview])
  })

  it('isolates cached progress by userId', async () => {
    const user1Value = createWordsPlanningContextPreview(targetDate, timeZone)
    const user2Value = {
      ...user1Value,
      targetDay: { ...user1Value.targetDay, completedReviewWords: 15 },
    }
    const loader = vi
      .fn()
      .mockResolvedValueOnce(user1Value)
      .mockResolvedValueOnce(user2Value)

    await fetchWordsExecutionProgress({ userId: 'user-1', targetDate, timeZone, loader })
    expect(readCachedWordsExecutionProgress('user-2', targetDate, timeZone)).toBeNull()

    const loadedUser2 = await fetchWordsExecutionProgress({
      userId: 'user-2',
      targetDate,
      timeZone,
      loader,
    })
    expect(loadedUser2).toEqual(user2Value)
    expect(loader).toHaveBeenCalledTimes(2)
  })

  it('bypasses fresh TTL when force is true', async () => {
    const firstValue = createWordsPlanningContextPreview(targetDate, timeZone)
    const secondValue = {
      ...firstValue,
      targetDay: { ...firstValue.targetDay, completedNewWords: 11 },
    }
    const loader = vi
      .fn()
      .mockResolvedValueOnce(firstValue)
      .mockResolvedValueOnce(secondValue)

    await fetchWordsExecutionProgress({ userId: 'user-1', targetDate, timeZone, loader })
    const forced = await fetchWordsExecutionProgress({
      userId: 'user-1',
      targetDate,
      timeZone,
      force: true,
      loader,
    })

    expect(forced).toEqual(secondValue)
    expect(loader).toHaveBeenCalledTimes(2)
  })
})
