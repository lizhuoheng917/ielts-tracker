import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { format } from 'date-fns'
import {
  CalendarRange,
  Clock3,
  ListChecks,
  Pause,
  Play,
  RotateCcw,
  Square,
} from 'lucide-react'
import type { TimerSubject } from '@/lib/types'
import { useTimerStore } from '@/stores/timerStore'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { MetricGroup } from '@/components/ui/metric-group'
import { RecordFormDialog } from './TimerDialogs'
import {
  formatDuration,
  formatTimerDisplay,
  PRESETS,
  SUBJECT_CONFIG,
} from './timerConstants'
import { useWorkspaceConfig } from '@/features/workspace/useWorkspaceConfig'
import { useWorkspaceBucketStore } from '@/features/workspace/workspaceBucketStore'
import { filterRecordsByProfile } from '@/features/workspace/workspaceBuckets'

// ===== 统计摘要卡片 =====
export function StatsSummary() {
  const workspaceConfig = useWorkspaceConfig()
  const profileBuckets = useWorkspaceBucketStore((s) => s.buckets)
  const rawRecords = useTimerStore((s) => s.records)
  const records = useMemo(
    () => filterRecordsByProfile(rawRecords, 'timer_record', workspaceConfig.profileId, profileBuckets),
    [rawRecords, workspaceConfig.profileId, profileBuckets],
  )

  // 今日练习时长（秒）
  const todayStr = format(new Date(), 'yyyy-MM-dd')
  const todayDuration = useMemo(
    () => records.filter((r) => r.date === todayStr).reduce((sum, r) => sum + r.duration, 0),
    [records, todayStr]
  )

  // 本周练习时长（秒）
  const weekDuration = useMemo(() => {
    const now = new Date()
    const dayOfWeek = now.getDay() === 0 ? 6 : now.getDay() - 1 // 周一为起点
    const monday = new Date(now)
    monday.setDate(now.getDate() - dayOfWeek)
    const mondayStr = format(monday, 'yyyy-MM-dd')
    return records.filter((r) => r.date >= mondayStr).reduce((sum, r) => sum + r.duration, 0)
  }, [records])

  // 总练习次数
  const totalCount = records.length

  return (
    <MetricGroup
      ariaLabel="计时练习概览"
      columns={3}
      items={[
        {
          label: '今日练习',
          value: todayDuration > 0 ? formatDuration(todayDuration) : '—',
          description: '今天累计专注时长',
          icon: <Clock3 />,
          tone: 'primary',
        },
        {
          label: '本周练习',
          value: weekDuration > 0 ? formatDuration(weekDuration) : '—',
          description: '本周一至今',
          icon: <CalendarRange />,
          tone: 'success',
        },
        {
          label: '总练习次数',
          value: totalCount > 0 ? totalCount : '—',
          description: '已保存的计时记录',
          icon: <ListChecks />,
          tone: 'neutral',
        },
      ]}
    />
  )
}

// ===== 计时器区域 =====
export function TimerSection() {
  const workspaceConfig = useWorkspaceConfig()
  const subjectLabel = (key: TimerSubject) => workspaceConfig.subjectLabels[key]
  const {
    status,
    mode,
    subject,
    presetMinutes,
    remainingSeconds,
    elapsedSeconds,
    startTimer,
    pauseTimer,
    resumeTimer,
    stopTimer,
    resetTimer,
    tick,
    syncFromClock,
  } = useTimerStore()

  // 本地 UI 状态
  const [selectedMode, setSelectedMode] = useState<'countdown' | 'stopwatch'>(mode)
  const [selectedSubject, setSelectedSubject] = useState<TimerSubject>(subject)
  const [selectedPreset, setSelectedPreset] = useState<number | 'custom'>(presetMinutes)
  const [customMinutes, setCustomMinutes] = useState<string>('')
  const [showRecordDialog, setShowRecordDialog] = useState(false)
  const [pendingSession, setPendingSession] = useState<{
    subject: TimerSubject
    duration: number
  } | null>(null)

  const isRunning = status === 'running'
  const isPaused = status === 'paused'
  const isIdle = status === 'idle'
  const isFinished = status === 'finished'
  const isCustom = selectedPreset === 'custom'

  // 当前显示的秒数
  const displaySeconds = selectedMode === 'countdown' ? remainingSeconds : elapsedSeconds

  // 计时结束检测，弹出记录弹窗
  const prevStatusRef = useRef(status)
  useEffect(() => {
    if (status === 'finished' && prevStatusRef.current !== 'finished') {
      // 倒计时结束，自动弹出记录弹窗
      setPendingSession({
        subject,
        duration: elapsedSeconds || presetMinutes * 60,
      })
      setShowRecordDialog(true)
    }
    prevStatusRef.current = status
  }, [status, elapsedSeconds, presetMinutes, subject])

  // 每秒 tick，并在切回前台/解锁屏幕时按系统时钟立即校准
  useEffect(() => {
    if (!isRunning) return
    const interval = setInterval(() => {
      tick()
    }, 1000)
    const onResume = () => {
      if (document.visibilityState === 'visible') {
        syncFromClock()
      }
    }
    document.addEventListener('visibilitychange', onResume)
    window.addEventListener('focus', onResume)
    window.addEventListener('pageshow', onResume)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', onResume)
      window.removeEventListener('focus', onResume)
      window.removeEventListener('pageshow', onResume)
    }
  }, [isRunning, tick, syncFromClock])

  // 获取实际要使用的分钟数
  const getMinutes = useCallback((): number => {
    if (isCustom) {
      const val = parseInt(customMinutes, 10)
      return val > 0 ? val : 25
    }
    return selectedPreset as number
  }, [isCustom, customMinutes, selectedPreset])

  // 开始计时
  const handleStart = useCallback(() => {
    if (pendingSession) return
    const minutes = getMinutes()
    startTimer(selectedMode, selectedSubject, minutes)
  }, [pendingSession, selectedMode, selectedSubject, getMinutes, startTimer])

  // 暂停
  const handlePause = useCallback(() => {
    pauseTimer()
  }, [pauseTimer])

  // 继续
  const handleResume = useCallback(() => {
    resumeTimer()
  }, [resumeTimer])

  // 停止（手动停止，弹出记录弹窗）
  const handleStop = useCallback(() => {
    const actualSeconds = stopTimer()
    if (actualSeconds > 0) {
      setPendingSession({ subject, duration: actualSeconds })
      setShowRecordDialog(true)
    }
  }, [stopTimer, subject])

  const handleRecordSaved = useCallback(() => {
    setPendingSession(null)
    resetTimer()
  }, [resetTimer])

  const handleDiscardPending = useCallback(() => {
    setShowRecordDialog(false)
    setPendingSession(null)
    resetTimer()
  }, [resetTimer])

  // 取消/重置（不弹出记录弹窗）
  const handleCancel = useCallback(() => {
    resetTimer()
  }, [resetTimer])

  // 计时中禁止切换模式/科目/时长
  const canSwitch = isIdle && !pendingSession

  // SVG 圆环进度计算
  const totalSeconds = mode === 'countdown' ? presetMinutes * 60 : 0
  const progress = mode === 'countdown' && totalSeconds > 0
    ? 1 - (remainingSeconds / totalSeconds)
    : 0
  const radius = 88
  const circumference = 2 * Math.PI * radius
  const strokeDashoffset = circumference * (1 - progress)

  const subjectConfig = SUBJECT_CONFIG[selectedSubject]
  const gradientId = `ring-gradient-${selectedSubject}`

  return (
    <>
      <Card
        className={cn(
          'mb-4 overflow-hidden rounded-2xl transition-all duration-500',
          isRunning && 'ring-2 ring-primary/30',
          isPaused && 'ring-2 ring-warning/30',
          isFinished && 'ring-2 ring-success/30',
        )}
      >
        <CardContent className="py-6 md:py-8 px-5 md:px-6">
          {/* 科目选择：文字标签 + 图标 */}
          <div className="flex items-center justify-center gap-1.5 md:gap-2 flex-wrap mb-5 md:mb-6">
            {(Object.keys(SUBJECT_CONFIG) as TimerSubject[]).map((key) => {
              const config = SUBJECT_CONFIG[key]
              const isActive = selectedSubject === key
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => canSwitch && setSelectedSubject(key)}
                  disabled={!canSwitch}
                  aria-pressed={isActive}
                  aria-label={`选择${subjectLabel(key)}练习`}
                  className={cn(
                    'flex items-center gap-1 px-2.5 py-1.5 md:px-3 md:py-2 rounded-xl text-[13px] md:text-[14px] font-medium transition-all',
                    isActive
                      ? `${config.badgeClass} shadow-sm`
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted',
                    !canSwitch && 'opacity-40 cursor-not-allowed'
                  )}
                >
                  {config.icon}
                  {subjectLabel(key)}
                </button>
              )
            })}
          </div>

          {/* SVG 圆形进度环 */}
          <div className="flex items-center justify-center mb-5 md:mb-6">
            <svg
              width="200"
              height="200"
              viewBox="0 0 200 200"
              role="img"
              aria-label={`${subjectLabel(selectedSubject)}${selectedMode === 'countdown' ? '倒计时' : '正计时'} ${formatTimerDisplay(displaySeconds)}`}
              className="h-[180px] w-[180px] md:h-[240px] md:w-[240px]"
            >
              <defs>
                <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor={subjectConfig.gradientFrom} />
                  <stop offset="100%" stopColor={subjectConfig.gradientTo} />
                </linearGradient>
              </defs>
              {/* 背景圆 */}
              <circle cx="100" cy="100" r={radius} fill="none" stroke="currentColor" className="text-border" strokeWidth="8" strokeLinecap="round" />
              {/* 进度圆 */}
              <circle
                cx="100" cy="100" r={radius}
                fill="none"
                stroke={`url(#${gradientId})`}
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                transform="rotate(-90 100 100)"
                className="transition-all duration-1000 ease-linear"
                style={{ opacity: mode === 'countdown' ? 1 : 0.2 }}
              />
              {/* 时间文字 */}
              <text
                x="100" y="96"
                textAnchor="middle"
                fill="currentColor"
                className="text-foreground"
                fontSize="44"
                fontFamily="'Space Grotesk', system-ui, sans-serif"
                fontWeight="700"
                letterSpacing="-2"
              >
                {formatTimerDisplay(displaySeconds)}
              </text>
              {/* 状态文字 */}
              {isRunning && (
                <text x="100" y="124" textAnchor="middle" fill={subjectConfig.gradientFrom} fontSize="13" fontFamily="'Space Grotesk', system-ui, sans-serif" fontWeight="500">
                  进行中
                </text>
              )}
              {isPaused && (
                <text x="100" y="124" textAnchor="middle" fill="var(--status-warning)" fontSize="13" fontFamily="'Space Grotesk', system-ui, sans-serif" fontWeight="500">
                  已暂停
                </text>
              )}
              {isFinished && (
                <text x="100" y="124" textAnchor="middle" fill="var(--status-success)" fontSize="13" fontFamily="'Space Grotesk', system-ui, sans-serif" fontWeight="500">
                  已完成
                </text>
              )}
              {!isRunning && !isPaused && !isFinished && (
                <text x="100" y="124" textAnchor="middle" fill="currentColor" className="text-muted-foreground" fontSize="13" fontFamily="'Space Grotesk', system-ui, sans-serif" fontWeight="500">
                  {mode === 'countdown' ? `${presetMinutes} 分钟` : '正计时'}
                </text>
              )}
            </svg>
          </div>

          {/* 模式切换 + 时长预设（紧凑一行） */}
          <div className="flex items-center justify-center gap-2 flex-wrap mb-1">
            {/* 模式切换 */}
            <div className="flex items-center bg-muted rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => canSwitch && setSelectedMode('countdown')}
                disabled={!canSwitch}
                aria-pressed={selectedMode === 'countdown'}
                className={cn(
                  'px-2.5 py-1 rounded-md text-[12px] md:text-[13px] font-medium transition-all',
                  selectedMode === 'countdown'
                    ? 'bg-card text-foreground shadow-sm'
                    : 'text-muted-foreground'
                )}
              >
                倒计时
              </button>
              <button
                type="button"
                onClick={() => canSwitch && setSelectedMode('stopwatch')}
                disabled={!canSwitch}
                aria-pressed={selectedMode === 'stopwatch'}
                className={cn(
                  'px-2.5 py-1 rounded-md text-[12px] md:text-[13px] font-medium transition-all',
                  selectedMode === 'stopwatch'
                    ? 'bg-card text-foreground shadow-sm'
                    : 'text-muted-foreground'
                )}
              >
                正计时
              </button>
            </div>

            {/* 时长预设（仅倒计时模式显示，分隔线随之出现/隐藏） */}
            {selectedMode === 'countdown' && (
              <>
                <div className="w-px h-4 bg-border" />
                <div className="flex items-center gap-1">
                {PRESETS.map((min) => (
                  <button
                    key={min}
                    type="button"
                    onClick={() => canSwitch && setSelectedPreset(min)}
                    disabled={!canSwitch}
                    aria-pressed={selectedPreset === min}
                    aria-label={`设置倒计时 ${min} 分钟`}
                    className={cn(
                      'px-2 py-1 rounded-md text-[12px] md:text-[13px] font-medium transition-all',
                      selectedPreset === min
                        ? `${subjectConfig.badgeClass}`
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {min}m
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => canSwitch && setSelectedPreset('custom')}
                  disabled={!canSwitch}
                  aria-pressed={isCustom}
                  className={cn(
                    'px-2 py-1 rounded-md text-[12px] md:text-[13px] font-medium transition-all',
                    isCustom
                      ? `${subjectConfig.badgeClass}`
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  自定义
                </button>
                </div>
              </>
            )}
          </div>

          {/* 自定义时长输入 */}
          {selectedMode === 'countdown' && isCustom && (
            <div className="flex items-center justify-center mt-3">
              <input
                aria-label="自定义倒计时分钟数"
                type="number"
                min={1}
                max={180}
                placeholder="分钟"
                value={customMinutes}
                onChange={(e) => setCustomMinutes(e.target.value)}
                className="w-20 text-center bg-background border border-input rounded-lg px-2 py-1.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/30"
                disabled={!canSwitch}
              />
            </div>
          )}

          {/* 控制按钮 */}
          <div className="flex items-center justify-center gap-3 md:gap-4 mt-4 md:mt-5">
            {isIdle && !pendingSession && (
              <button
                type="button"
                onClick={handleStart}
                aria-label="开始计时"
                className="flex h-12 w-12 md:h-14 md:w-14 items-center justify-center rounded-full text-white shadow-lg transition-all hover:scale-105 active:scale-95"
                style={{ background: `linear-gradient(135deg, ${subjectConfig.gradientFrom}, ${subjectConfig.gradientTo})` }}
              >
                <Play className="h-5 w-5 md:h-6 md:w-6 ml-0.5" />
              </button>
            )}
            {isRunning && (
              <>
                <button
                  type="button"
                  onClick={handlePause}
                  aria-label="暂停计时"
                  className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-warning-border text-warning transition-all hover:bg-warning-surface active:scale-95 md:h-11 md:w-11"
                >
                  <Pause className="h-4 w-4 md:h-5 md:w-5" />
                </button>
                <button
                  type="button"
                  onClick={handleStop}
                  aria-label="结束并记录练习"
                  className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-danger-border text-danger transition-all hover:bg-danger-surface active:scale-95 md:h-11 md:w-11"
                >
                  <Square className="h-3.5 w-3.5 md:h-4 md:w-4" />
                </button>
              </>
            )}
            {isPaused && (
              <>
                <button
                  type="button"
                  onClick={handleStop}
                  aria-label="结束并记录练习"
                  className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-danger-border text-danger transition-all hover:bg-danger-surface active:scale-95 md:h-11 md:w-11"
                >
                  <Square className="h-3.5 w-3.5 md:h-4 md:w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleResume}
                  aria-label="继续计时"
                  className="flex h-12 w-12 md:h-14 md:w-14 items-center justify-center rounded-full text-white shadow-lg transition-all hover:scale-105 active:scale-95"
                  style={{ background: `linear-gradient(135deg, ${subjectConfig.gradientFrom}, ${subjectConfig.gradientTo})` }}
                >
                  <Play className="h-5 w-5 md:h-6 md:w-6 ml-0.5" />
                </button>
                <button
                  type="button"
                  onClick={handleCancel}
                  aria-label="取消本次计时"
                  className="flex h-10 w-10 md:h-11 md:w-11 items-center justify-center rounded-full border-2 border-border text-muted-foreground hover:bg-muted transition-all active:scale-95"
                >
                  <RotateCcw className="h-4 w-4 md:h-5 md:w-5" />
                </button>
              </>
            )}
            {isFinished && !pendingSession && (
              <button
                type="button"
                onClick={handleCancel}
                aria-label="重新开始计时"
                className="flex h-12 w-12 items-center justify-center rounded-full bg-success text-success-foreground shadow-lg transition-all hover:scale-105 active:scale-95 md:h-14 md:w-14"
              >
                <RotateCcw className="h-5 w-5 md:h-6 md:w-6" />
              </button>
            )}
          </div>
        </CardContent>
      </Card>

      {pendingSession && (
        <div
          className="mb-4 flex flex-col gap-3 rounded-xl border border-warning-border bg-warning-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
          role="status"
          aria-live="polite"
        >
          <div>
            <p className="text-sm font-semibold text-foreground">本次练习尚未保存</p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {SUBJECT_CONFIG[pendingSession.subject].label} · {formatDuration(pendingSession.duration)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" onClick={() => setShowRecordDialog(true)}>
              继续填写
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={handleDiscardPending}>
              丢弃本次
            </Button>
          </div>
        </div>
      )}

      {/* 记录弹窗 */}
      {pendingSession && (
        <RecordFormDialog
          open={showRecordDialog}
          onOpenChange={setShowRecordDialog}
          onSaved={handleRecordSaved}
          defaultSubject={pendingSession.subject}
          defaultDuration={pendingSession.duration}
        />
      )}
    </>
  )
}
