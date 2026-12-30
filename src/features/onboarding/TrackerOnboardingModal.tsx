import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookA,
  CalendarDays,
  ListTodo,
  PenTool,
  Sparkles,
  Timer,
  WandSparkles,
} from 'lucide-react'

import { BrandMark } from '@/components/brand/brand-mark'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { isLocalDate } from '@/lib/localDate'
import { cn } from '@/lib/utils'
import { useSettingsStore } from '@/stores/settingsStore'
import {
  KAOYAN_ENGLISH_OPTIONS,
  KAOYAN_MATH_OPTIONS,
  WORKSPACE_PRESETS,
  WORKSPACE_PROFILE_IDS,
} from '@/features/workspace/workspaceConfig'
import { useWorkspaceConfig } from '@/features/workspace/useWorkspaceConfig'

const CORE_MODULES = [
  {
    icon: ListTodo,
    title: '学习计划',
    location: '侧栏 · 计划（/plans）',
    description: '管理每日、每周与单次任务，首页自动同步今日待办。',
  },
  {
    icon: Timer,
    title: '专注练习',
    location: '侧栏 · 练习（/practice）',
    description: '用计时器完成专项训练，自动沉淀学习时长与经验值。',
  },
  {
    icon: PenTool,
    title: '模考记录',
    location: '侧栏 · 模考（/exam）',
    description: '录入整套与分科模考成绩，跟踪各科提分趋势。',
  },
  {
    icon: BookA,
    title: '词汇中心与复盘',
    location: '词汇（/words）· 复盘（/stats）',
    description: '与 Lexi Words 联动看词量，在复盘页查看热力图与趋势。',
  },
] as const

const AI_HIGHLIGHTS = [
  {
    icon: PenTool,
    title: 'AI 写作批改与逐句改写',
    location: '模考页 → /exam/writing',
    description: '支持雅思与考研英语作文批改及逐句润色（雅思与考研模式默认开启）。',
  },
  {
    icon: WandSparkles,
    title: 'AI 计划草案',
    location: '学习计划页（/plans）',
    description: '结合你的时间与进度生成计划草案，确认后再写入。',
  },
  {
    icon: Sparkles,
    title: '今日 AI 学习建议',
    location: '今日学习首页（/）',
    description: '根据近期学习记录给出可直接执行的当日建议。',
  },
  {
    icon: BarChart3,
    title: 'AI 复盘分析与助手',
    location: '学习复盘页（/stats）',
    description: '汇总练习与模考数据，帮你识别薄弱项与下一步重点。',
  },
] as const

export interface TrackerOnboardingModalProps {
  open: boolean
  isReplay: boolean
  onComplete: () => void
  onDismiss: () => void
}

export function TrackerOnboardingModal({
  open,
  isReplay,
  onComplete,
  onDismiss,
}: TrackerOnboardingModalProps) {
  const storedExamDate = useSettingsStore((state) => state.examDate)
  const setExamDate = useSettingsStore((state) => state.setExamDate)
  const applyWorkspacePreset = useSettingsStore((state) => state.applyWorkspacePreset)
  const applyKaoyanTrack = useSettingsStore((state) => state.applyKaoyanTrack)
  const workspaceConfig = useWorkspaceConfig()
  const [step, setStep] = useState<0 | 1>(0)
  const [examDateDraft, setExamDateDraft] = useState(storedExamDate ?? '')

  useEffect(() => {
    if (!open) return
    setStep(0)
    setExamDateDraft(storedExamDate ?? '')
  }, [open, storedExamDate])

  const handleFinish = () => {
    const trimmed = examDateDraft.trim()
    if (trimmed && isLocalDate(trimmed)) {
      setExamDate(trimmed)
    }
    onComplete()
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onDismiss()
      }}
    >
      <DialogContent className="flex max-h-[90dvh] max-w-[calc(100vw-1.5rem)] flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-xl">
        <DialogHeader className="shrink-0 border-b border-border/80 px-5 pb-4 pt-5 pr-12">
          <div className="flex items-center gap-3">
            <BrandMark className="size-10 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                  {step === 0 ? '第 1 / 2 步' : '第 2 / 2 步'}
                </span>
                {isReplay && (
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                    引导重放
                  </span>
                )}
              </div>
              <DialogTitle className="mt-1.5 text-lg">
                {step === 0 ? '核心功能都在这里' : '内置 AI 帮你更高效备考'}
              </DialogTitle>
            </div>
          </div>
          <DialogDescription className="mt-2 text-xs leading-5 sm:text-sm">
            {step === 0
              ? '花 20 秒了解四个常用模块的位置，无需预先创建任何内容。'
              : '登录并确认本机归属后，即可在各模块直接调用内置 AI。'}
          </DialogDescription>
          <div className="mt-3 flex gap-1.5" aria-hidden="true">
            {[0, 1].map((index) => (
              <span
                key={index}
                className={cn(
                  'h-1 flex-1 rounded-full transition-colors',
                  index <= step ? 'bg-primary' : 'bg-muted',
                )}
              />
            ))}
          </div>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {step === 0 ? (
            <div className="space-y-3.5">
              {/* 顶部优先：选择当前学习场景，考研模式动态展开组合 */}
              <div className="space-y-2 rounded-xl border border-primary/20 bg-primary/[0.03] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-foreground">先选择你的学习场景</span>
                  <span className="text-[11px] text-muted-foreground">后续可随时在设置中修改</span>
                </div>
                <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="学习场景预设">
                  {WORKSPACE_PROFILE_IDS.map((profileId) => {
                    const preset = WORKSPACE_PRESETS[profileId]
                    const isActive = workspaceConfig.profileId === profileId
                    return (
                      <button
                        key={profileId}
                        type="button"
                        role="radio"
                        aria-checked={isActive}
                        onClick={() => applyWorkspacePreset(profileId)}
                        className={cn(
                          'rounded-lg border px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                          isActive
                            ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                            : 'border-border/80 bg-background text-foreground hover:border-primary/35',
                        )}
                      >
                        <p className="text-xs font-semibold">{preset.name}</p>
                        <p className={cn('mt-0.5 truncate text-[10px]', isActive ? 'text-primary-foreground/85' : 'text-muted-foreground')}>
                          {preset.shortName}
                        </p>
                      </button>
                    )
                  })}
                </div>

                {workspaceConfig.profileId === 'kaoyan' && (
                  <div className="space-y-2 border-t border-primary/15 pt-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 text-[11px] text-muted-foreground">英语：</span>
                      {KAOYAN_ENGLISH_OPTIONS.map((option) => (
                        <Button
                          key={option}
                          type="button"
                          size="sm"
                          variant={workspaceConfig.subjectLabels.reading === option ? 'default' : 'outline'}
                          className="h-6 px-2 text-[11px]"
                          onClick={() => applyKaoyanTrack({
                            english: option,
                            math: (KAOYAN_MATH_OPTIONS as readonly string[]).includes(workspaceConfig.subjectLabels.writing)
                              ? workspaceConfig.subjectLabels.writing
                              : KAOYAN_MATH_OPTIONS[0],
                            major: workspaceConfig.subjectLabels.speaking,
                          })}
                        >
                          {option}
                        </Button>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 text-[11px] text-muted-foreground">数学/专一：</span>
                      {KAOYAN_MATH_OPTIONS.map((option) => (
                        <Button
                          key={option}
                          type="button"
                          size="sm"
                          variant={workspaceConfig.subjectLabels.writing === option ? 'default' : 'outline'}
                          className="h-6 px-2 text-[11px]"
                          onClick={() => applyKaoyanTrack({
                            english: (KAOYAN_ENGLISH_OPTIONS as readonly string[]).includes(workspaceConfig.subjectLabels.reading)
                              ? workspaceConfig.subjectLabels.reading
                              : KAOYAN_ENGLISH_OPTIONS[0],
                            math: option,
                            major: workspaceConfig.subjectLabels.speaking,
                          })}
                        >
                          {option}
                        </Button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                {CORE_MODULES.map((item) => (
                  <div
                    key={item.title}
                    className="rounded-xl border border-border/80 bg-background/80 p-3.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                        <item.icon className="size-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground">{item.title}</p>
                        <p className="truncate text-[11px] font-medium text-primary/90">{item.location}</p>
                      </div>
                    </div>
                    <p className="mt-2 text-xs leading-5 text-muted-foreground">{item.description}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid gap-2.5 sm:grid-cols-2">
                {AI_HIGHLIGHTS.map((item) => (
                  <div
                    key={item.title}
                    className="rounded-xl border border-primary/15 bg-primary/[0.035] p-3.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                        <item.icon className="size-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground">{item.title}</p>
                        <p className="truncate text-[11px] font-medium text-primary/90">{item.location}</p>
                      </div>
                    </div>
                    <p className="mt-2 text-xs leading-5 text-muted-foreground">{item.description}</p>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-border/80 bg-muted/25 p-3.5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <Label
                      htmlFor="tracker-onboarding-exam-date"
                      className="flex items-center gap-1.5 text-sm font-semibold text-foreground"
                    >
                      <CalendarDays className="size-4 text-primary" aria-hidden="true" />
                      目标考试日期（选填）
                    </Label>
                    <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                      填写后自动开启首页倒计时，也可以跳过稍后再设。
                    </p>
                  </div>
                  <Input
                    id="tracker-onboarding-exam-date"
                    type="date"
                    value={examDateDraft}
                    onChange={(event) => setExamDateDraft(event.target.value)}
                    className="h-10 w-full shrink-0 sm:w-44"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="shrink-0 flex-row items-center justify-between gap-2 border-t border-border/80 px-5 py-3.5 sm:justify-between">
          {step === 0 ? (
            <>
              <Button type="button" variant="ghost" onClick={onDismiss}>
                跳过引导
              </Button>
              <Button type="button" onClick={() => setStep(1)}>
                下一步：看看 AI 功能
                <ArrowRight aria-hidden="true" />
              </Button>
            </>
          ) : (
            <>
              <Button type="button" variant="outline" onClick={() => setStep(0)}>
                <ArrowLeft aria-hidden="true" />
                上一步
              </Button>
              <Button type="button" onClick={handleFinish}>
                {examDateDraft.trim() ? '保存并开始使用' : '开始使用'}
                <ArrowRight aria-hidden="true" />
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
