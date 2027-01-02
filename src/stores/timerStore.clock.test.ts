import { afterEach, describe, expect, it, vi } from 'vitest'
import { useTimerStore } from './timerStore'

describe('timerStore background clock reconciliation', () => {
  afterEach(() => {
    useTimerStore.getState().resetTimer()
    vi.restoreAllMocks()
  })

  it('catches up countdown elapsed/remaining after background sleep and finishes cleanly', () => {
    const start = 1_700_000_000_000
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(start)

    useTimerStore.getState().startTimer('countdown', 'reading', 10)
    expect(useTimerStore.getState().remainingSeconds).toBe(600)

    // Simulate app suspended for 3 minutes and resumed.
    nowSpy.mockReturnValue(start + 180_000)
    useTimerStore.getState().syncFromClock()
    expect(useTimerStore.getState().status).toBe('running')
    expect(useTimerStore.getState().elapsedSeconds).toBe(180)
    expect(useTimerStore.getState().remainingSeconds).toBe(420)

    // Pause preserves accumulated seconds and resumes accurately.
    useTimerStore.getState().pauseTimer()
    nowSpy.mockReturnValue(start + 300_000)
    useTimerStore.getState().resumeTimer()
    nowSpy.mockReturnValue(start + 750_000) // +450s -> total 630s >= 600s
    useTimerStore.getState().syncFromClock()
    expect(useTimerStore.getState().status).toBe('finished')
    expect(useTimerStore.getState().elapsedSeconds).toBe(600)
    expect(useTimerStore.getState().remainingSeconds).toBe(0)
  })

  it('catches up stopwatch across pause/resume without losing time', () => {
    const start = 1_700_000_000_000
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(start)

    useTimerStore.getState().startTimer('stopwatch', 'writing', 25)
    nowSpy.mockReturnValue(start + 65_000)
    useTimerStore.getState().syncFromClock()
    expect(useTimerStore.getState().elapsedSeconds).toBe(65)

    useTimerStore.getState().pauseTimer()
    nowSpy.mockReturnValue(start + 125_000)
    useTimerStore.getState().syncFromClock()
    expect(useTimerStore.getState().elapsedSeconds).toBe(65)

    useTimerStore.getState().resumeTimer()
    nowSpy.mockReturnValue(start + 185_000) // +60s -> total 125s
    useTimerStore.getState().syncFromClock()
    expect(useTimerStore.getState().elapsedSeconds).toBe(125)
  })
})
