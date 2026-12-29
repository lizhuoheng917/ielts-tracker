import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2, RefreshCw, Target } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { LexiWordsPlanningContextV1 } from '@/contracts/lexiCrossProduct'
import {
  createWordsPlanningContextPreview,
  describeWordsExecutionProgress,
} from '@/features/words-planning/wordsPlanningContext'
import { toLocalDate } from '@/lib/localDate'
import {
  fetchWordsExecutionProgress,
  readCachedWordsExecutionProgress,
  WORDS_PROGRESS_FOCUS_THROTTLE_MS,
  wordsExecutionProgressCacheKey,
} from './wordsExecutionProgressCache'
import { resolveWordsPlanningTimeZone } from './wordsPlanRecommendationView'

type ProgressStatus = 'idle' | 'loading' | 'ready' | 'unavailable'

type ScopedContextState = {
  key: string
  context: LexiWordsPlanningContextV1 | null
  status: ProgressStatus
}

interface Props {
  userId: string | null
  preview?: boolean
}

function buildInitialState(
  cacheKey: string,
  userId: string | null,
  targetDate: string,
  timeZone: string,
  preview: boolean,
): ScopedContextState {
  if (preview) {
    return {
      key: cacheKey,
      context: createWordsPlanningContextPreview(targetDate, timeZone),
      status: 'ready',
    }
  }
  if (!userId) {
    return { key: cacheKey, context: null, status: 'idle' }
  }
  const cached = readCachedWordsExecutionProgress(userId, targetDate, timeZone)
  if (cached) {
    return { key: cacheKey, context: cached.context, status: 'ready' }
  }
  return { key: cacheKey, context: null, status: 'loading' }
}

export function WordsExecutionProgress({ userId, preview = false }: Props) {
  const targetDate = toLocalDate()
  const timeZone = resolveWordsPlanningTimeZone()
  const cacheKey = preview
    ? `preview:${targetDate}:${timeZone}`
    : userId
      ? wordsExecutionProgressCacheKey(userId, targetDate, timeZone)
      : `none:${targetDate}:${timeZone}`

  const [state, setState] = useState<ScopedContextState>(() =>
    buildInitialState(cacheKey, userId, targetDate, timeZone, preview),
  )
  const [refreshing, setRefreshing] = useState(false)
  const requestVersion = useRef(0)
  const lastFocusRefreshAt = useRef(0)

  const current = state.key === cacheKey
    ? state
    : buildInitialState(cacheKey, userId, targetDate, timeZone, preview)
  const { context, status } = current

  const refresh = useCallback(async (force: boolean) => {
    const version = requestVersion.current + 1
    requestVersion.current = version
    if (preview) {
      setState({
        key: cacheKey,
        context: createWordsPlanningContextPreview(targetDate, timeZone),
        status: 'ready',
      })
      setRefreshing(false)
      return
    }
    if (!userId) {
      setState({ key: cacheKey, context: null, status: 'idle' })
      setRefreshing(false)
      return
    }

    const cached = readCachedWordsExecutionProgress(userId, targetDate, timeZone)
    if (cached && !force) {
      setState({ key: cacheKey, context: cached.context, status: 'ready' })
      if (cached.isFresh) {
        setRefreshing(false)
        return
      }
      setRefreshing(true)
    } else if (cached) {
      setState({ key: cacheKey, context: cached.context, status: 'ready' })
      setRefreshing(true)
    } else {
      setState({ key: cacheKey, context: null, status: 'loading' })
      setRefreshing(true)
    }

    try {
      const next = await fetchWordsExecutionProgress({
        userId,
        targetDate,
        timeZone,
        force,
      })
      if (requestVersion.current !== version) return
      setState({ key: cacheKey, context: next, status: 'ready' })
      lastFocusRefreshAt.current = Date.now()
    } catch {
      if (requestVersion.current !== version) return
      if (!cached) {
        setState({ key: cacheKey, context: null, status: 'unavailable' })
      }
    } finally {
      if (requestVersion.current === version) {
        setRefreshing(false)
      }
    }
  }, [cacheKey, preview, targetDate, timeZone, userId])

  useEffect(() => {
    lastFocusRefreshAt.current = Date.now()
    void refresh(false)
    return () => {
      requestVersion.current += 1
    }
  }, [refresh])

  useEffect(() => {
    if (preview || !userId || typeof window === 'undefined') return
    const refreshOnFocus = () => {
      if (document.visibilityState === 'hidden') return
      if (Date.now() - lastFocusRefreshAt.current < WORDS_PROGRESS_FOCUS_THROTTLE_MS) return
      lastFocusRefreshAt.current = Date.now()
      void refresh(true)
    }
    window.addEventListener('focus', refreshOnFocus)
    return () => window.removeEventListener('focus', refreshOnFocus)
  }, [preview, refresh, userId])

  const progress = context ? describeWordsExecutionProgress(context) : null
  const percent = progress?.completionRate ?? 0

  return (
    <div className="mt-3 rounded-xl border border-border/75 bg-background/70 px-3 py-3" aria-label="Words 今日执行进度">
      <div className="flex min-w-0 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
            <Target className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold">Words 今日执行</p>
            <p className="truncate text-[11px] text-muted-foreground">按需读取已同步的云端进度</p>
          </div>
        </div>
        {(status === 'ready' || status === 'unavailable') && !preview && userId && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={refreshing}
            onClick={() => { void refresh(true) }}
            aria-label="刷新 Words 今日执行进度"
          >
            <RefreshCw className={cn('size-3.5', refreshing && 'animate-spin')} aria-hidden="true" />
          </Button>
        )}
      </div>

      {status === 'loading' && !context && (
        <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground" role="status">
          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          正在读取 Words 今日进度…
        </p>
      )}

      {status === 'idle' && !userId && !preview && (
        <p className="mt-3 text-xs leading-5 text-muted-foreground">登录同一个 Lexi 账号后即可查看。</p>
      )}

      {status === 'unavailable' && (
        <p className="mt-3 text-xs leading-5 text-muted-foreground" role="status">暂时未读取到 Words 进度，可稍后刷新。</p>
      )}

      {status === 'ready' && progress && progress.plannedWords === 0 && (
        <p className="mt-3 text-xs leading-5 text-muted-foreground">Words 今日暂无已确认的词汇目标。</p>
      )}

      {status === 'ready' && progress && progress.plannedWords > 0 && (
        <div className="mt-3 space-y-2.5">
          <dl className="grid grid-cols-3 gap-2">
            <div>
              <dt className="text-[11px] text-muted-foreground">已完成</dt>
              <dd className="mt-0.5 text-base font-semibold tabular-nums">{progress.completedWords}<span className="ml-0.5 text-[11px] font-normal text-muted-foreground">词</span></dd>
            </div>
            <div>
              <dt className="text-[11px] text-muted-foreground">今日目标</dt>
              <dd className="mt-0.5 text-base font-semibold tabular-nums">{progress.plannedWords}<span className="ml-0.5 text-[11px] font-normal text-muted-foreground">词</span></dd>
            </div>
            <div>
              <dt className="text-[11px] text-muted-foreground">剩余</dt>
              <dd className="mt-0.5 text-base font-semibold tabular-nums">{progress.remainingWords}<span className="ml-0.5 text-[11px] font-normal text-muted-foreground">词</span></dd>
            </div>
          </dl>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
            <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${Math.min(100, percent)}%` }} />
          </div>
          <p className="text-[11px] leading-5 text-muted-foreground">
            新词 {progress.completedNewWords}/{progress.plannedNewWords} · 复习 {progress.completedReviewWords}/{progress.plannedReviewWords}
          </p>
        </div>
      )}
    </div>
  )
}
