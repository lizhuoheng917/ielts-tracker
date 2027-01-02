import { useEffect, useState } from 'react'
import {
  BookMarked,
  Check,
  Layers,
  LayoutGrid,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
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
import { SectionHeader } from '@/components/ui/section-header'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import { useSettingsStore } from '@/stores/settingsStore'
import {
  CORE_SUBJECT_KEYS,
  KAOYAN_ENGLISH_OPTIONS,
  KAOYAN_MATH_OPTIONS,
  OPTIONAL_MODULE_IDS,
  SCORE_SCALE_IDS,
  SCORE_SCALE_META,
  WORKSPACE_PRESETS,
  WORKSPACE_PROFILE_IDS,
  type OptionalModuleId,
  type ScoreScaleId,
} from './workspaceConfig'
import { useWorkspaceConfig } from './useWorkspaceConfig'

const MODULE_META: Record<OptionalModuleId, { title: string; description: string }> = {
  words: {
    title: '词汇中心',
    description: '侧栏入口与首页 Words 词汇学习摘要卡片',
  },
  exam: {
    title: '模考记录',
    description: '分科模拟考试、分数输入与提分趋势',
  },
  writingFeedback: {
    title: 'AI 写作批改',
    description: '支持雅思 Task 1/2 与考研英语一/二大小作文批改',
  },
  diary: {
    title: '学习日记',
    description: '每日学习感受与心情记录',
  },
  achievements: {
    title: '成就系统',
    description: '等级、经验值与徽章里程碑',
  },
}

function resolveKaoyanEnglish(label: string): string {
  return (KAOYAN_ENGLISH_OPTIONS as readonly string[]).includes(label)
    ? label
    : KAOYAN_ENGLISH_OPTIONS[0]
}

function resolveKaoyanMath(label: string): string {
  return (KAOYAN_MATH_OPTIONS as readonly string[]).includes(label)
    ? label
    : KAOYAN_MATH_OPTIONS[0]
}

export function WorkspaceSettingsCard() {
  const workspaceConfig = useWorkspaceConfig()
  const applyWorkspacePreset = useSettingsStore((state) => state.applyWorkspacePreset)
  const applyKaoyanTrack = useSettingsStore((state) => state.applyKaoyanTrack)
  const setWorkspaceSubtitle = useSettingsStore((state) => state.setWorkspaceSubtitle)
  const setWorkspaceSubjectLabel = useSettingsStore((state) => state.setWorkspaceSubjectLabel)
  const setWorkspaceSubjectScoreScale = useSettingsStore((state) => state.setWorkspaceSubjectScoreScale)
  const setWorkspaceModuleEnabled = useSettingsStore((state) => state.setWorkspaceModuleEnabled)
  const resetWorkspaceConfig = useSettingsStore((state) => state.resetWorkspaceConfig)

  const [presetDialogOpen, setPresetDialogOpen] = useState(false)
  const [subjectsDialogOpen, setSubjectsDialogOpen] = useState(false)
  const [modulesDialogOpen, setModulesDialogOpen] = useState(false)
  const [kaoyanMajorDraft, setKaoyanMajorDraft] = useState(workspaceConfig.subjectLabels.speaking)

  useEffect(() => {
    if (presetDialogOpen && workspaceConfig.profileId === 'kaoyan') {
      setKaoyanMajorDraft(workspaceConfig.subjectLabels.speaking)
    }
  }, [presetDialogOpen, workspaceConfig.profileId, workspaceConfig.subjectLabels.speaking])

  const activePreset = WORKSPACE_PRESETS[workspaceConfig.profileId]
  const enabledModuleCount = OPTIONAL_MODULE_IDS.filter(
    (moduleId) => workspaceConfig.enabledModules[moduleId],
  ).length
  const subjectSummary = CORE_SUBJECT_KEYS.map((key) => {
    const label = workspaceConfig.subjectLabels[key]
    const scale = SCORE_SCALE_META[workspaceConfig.subjectScoreScales[key]].shortLabel
    return `${label}(${scale})`
  }).join(' · ')

  const selectedKaoyanEnglish = resolveKaoyanEnglish(workspaceConfig.subjectLabels.reading)
  const selectedKaoyanMath = resolveKaoyanMath(workspaceConfig.subjectLabels.writing)

  return (
    <>
      <Card>
        <CardHeader className="border-b border-border/80">
          <SectionHeader
            eyebrow="Workspace"
            title="工作台模式与科目"
            description="通过弹窗切换场景预设、核心科目评分制与侧栏模块，保持设置页清爽。"
            action={(
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={resetWorkspaceConfig}
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                恢复默认
              </Button>
            )}
          />
        </CardHeader>
        <CardContent className="space-y-2.5">
          {/* Row 1: 场景预设 */}
          <div className="flex min-h-16 flex-col gap-3 rounded-xl border border-border/80 bg-background/70 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <span
                aria-hidden="true"
                className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"
              >
                <Layers className="size-4" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium leading-5 text-foreground">场景预设</p>
                  <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                    {activePreset.name}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-xs leading-5 text-muted-foreground">
                  副标题：{workspaceConfig.subtitle}
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full shrink-0 sm:w-auto"
              onClick={() => setPresetDialogOpen(true)}
            >
              切换场景
            </Button>
          </div>

          {/* Row 2: 核心科目与评分制 */}
          <div className="flex min-h-16 flex-col gap-3 rounded-xl border border-border/80 bg-background/70 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <span
                aria-hidden="true"
                className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"
              >
                <SlidersHorizontal className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="font-medium leading-5 text-foreground">核心科目与评分制</p>
                <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-muted-foreground">
                  {subjectSummary}
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full shrink-0 sm:w-auto"
              onClick={() => setSubjectsDialogOpen(true)}
            >
              配置科目
            </Button>
          </div>

          {/* Row 3: 可选功能模块 */}
          <div className="flex min-h-16 flex-col gap-3 rounded-xl border border-border/80 bg-background/70 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <span
                aria-hidden="true"
                className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"
              >
                <LayoutGrid className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="font-medium leading-5 text-foreground">可选功能模块</p>
                <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                  已开启 {enabledModuleCount} / {OPTIONAL_MODULE_IDS.length} 项侧栏与首页可选模块
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full shrink-0 sm:w-auto"
              onClick={() => setModulesDialogOpen(true)}
            >
              管理模块
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 弹窗 1：选择学习场景预设（含考研动态展开组合） */}
      <Dialog open={presetDialogOpen} onOpenChange={setPresetDialogOpen}>
        <DialogContent className="flex max-h-[min(90dvh,46rem)] max-w-[calc(100vw-1.5rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(92vw,38rem)]">
          <DialogHeader className="shrink-0 border-b border-border py-4 pl-4 pr-12 sm:pl-5 sm:pr-12">
            <DialogTitle>选择学习场景预设</DialogTitle>
            <DialogDescription>
              切换场景会自动更新科目名称、模考评分制与推荐模块，历史记录与倒计时节点均会保留。
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
            <div className="space-y-2.5" role="radiogroup" aria-label="工作台场景预设">
              {WORKSPACE_PROFILE_IDS.map((profileId) => {
                const preset = WORKSPACE_PRESETS[profileId]
                const isActive = workspaceConfig.profileId === profileId
                return (
                  <div
                    key={profileId}
                    className={cn(
                      'rounded-xl border transition-colors',
                      isActive
                        ? 'border-primary/45 bg-primary/[0.04]'
                        : 'border-border/80 bg-background/70 hover:border-primary/25',
                    )}
                  >
                    <button
                      type="button"
                      role="radio"
                      aria-checked={isActive}
                      onClick={() => applyWorkspacePreset(profileId)}
                      className="flex w-full items-start justify-between gap-3 rounded-xl p-3.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-foreground">{preset.name}</span>
                          {isActive && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[10px] font-medium text-primary-foreground">
                              <Check className="size-2.5" aria-hidden="true" />
                              当前使用
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs leading-5 text-muted-foreground">
                          {preset.description}
                        </p>
                      </div>
                    </button>

                    {/* 考研模式选中时动态展开科目组合 */}
                    {profileId === 'kaoyan' && isActive && (
                      <div className="space-y-3 border-t border-primary/15 bg-background/60 px-3.5 py-3">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                          <BookMarked className="size-3.5 text-primary" aria-hidden="true" />
                          考研科目组合（即时生效）
                        </div>

                        <div className="space-y-1.5">
                          <p className="text-[11px] font-medium text-muted-foreground">英语科目（100 分制）</p>
                          <div className="flex flex-wrap gap-1.5">
                            {KAOYAN_ENGLISH_OPTIONS.map((option) => (
                              <Button
                                key={option}
                                type="button"
                                size="sm"
                                variant={selectedKaoyanEnglish === option ? 'default' : 'outline'}
                                className="h-7 px-2.5 text-xs"
                                onClick={() => applyKaoyanTrack({
                                  english: option,
                                  math: selectedKaoyanMath,
                                  major: kaoyanMajorDraft,
                                })}
                              >
                                {option}
                              </Button>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <p className="text-[11px] font-medium text-muted-foreground">数学 / 专业课一（150 分制）</p>
                          <div className="flex flex-wrap gap-1.5">
                            {KAOYAN_MATH_OPTIONS.map((option) => (
                              <Button
                                key={option}
                                type="button"
                                size="sm"
                                variant={selectedKaoyanMath === option ? 'default' : 'outline'}
                                className="h-7 px-2.5 text-xs"
                                onClick={() => applyKaoyanTrack({
                                  english: selectedKaoyanEnglish,
                                  math: option,
                                  major: kaoyanMajorDraft,
                                })}
                              >
                                {option}
                              </Button>
                            ))}
                          </div>
                        </div>

                        <div className="grid gap-1.5 sm:grid-cols-[5.5rem_1fr] sm:items-center">
                          <Label htmlFor="kaoyan-major-input" className="text-[11px] text-muted-foreground">
                            专业课名称
                          </Label>
                          <Input
                            id="kaoyan-major-input"
                            value={kaoyanMajorDraft}
                            maxLength={16}
                            placeholder="例如：408 计算机 / 专业课"
                            onChange={(event) => {
                              const next = event.target.value
                              setKaoyanMajorDraft(next)
                              setWorkspaceSubjectLabel('speaking', next)
                            }}
                            className="h-8 text-xs"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>

            <div className="space-y-1.5 border-t border-border/70 pt-3.5">
              <Label htmlFor="workspace-subtitle" className="text-xs font-medium text-foreground">
                侧栏副标题
              </Label>
              <Input
                id="workspace-subtitle"
                value={workspaceConfig.subtitle}
                maxLength={40}
                onChange={(event) => setWorkspaceSubtitle(event.target.value)}
                placeholder="例如：考研备考规划与复盘"
                className="h-9"
              />
            </div>
          </div>

          <DialogFooter className="mx-0 mb-0 shrink-0 border-t border-border px-4 py-3 sm:px-5">
            <Button type="button" onClick={() => setPresetDialogOpen(false)}>
              完成
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 弹窗 2：核心科目与评分制 */}
      <Dialog open={subjectsDialogOpen} onOpenChange={setSubjectsDialogOpen}>
        <DialogContent className="flex max-h-[min(90dvh,46rem)] max-w-[calc(100vw-1.5rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(92vw,38rem)]">
          <DialogHeader className="shrink-0 border-b border-border py-4 pl-4 pr-12 sm:pl-5 sm:pr-12">
            <DialogTitle>核心科目与评分制</DialogTitle>
            <DialogDescription>
              重命名仅改变界面展示，不影响历史记录与云同步；非 9 分制分数会自动按比例无损换算存储。
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 space-y-2.5 overflow-y-auto px-4 py-4 sm:px-5">
            {CORE_SUBJECT_KEYS.map((key, index) => {
              const scale = workspaceConfig.subjectScoreScales[key]
              return (
                <div
                  key={key}
                  className="grid gap-2.5 rounded-xl border border-border/80 bg-background/70 p-3 sm:grid-cols-[1fr_11.5rem] sm:items-center"
                >
                  <div className="space-y-1">
                    <Label htmlFor={`workspace-subject-${key}`} className="text-[11px] text-muted-foreground">
                      科目 {index + 1}
                    </Label>
                    <Input
                      id={`workspace-subject-${key}`}
                      value={workspaceConfig.subjectLabels[key]}
                      maxLength={16}
                      onChange={(event) => setWorkspaceSubjectLabel(key, event.target.value)}
                      className="h-9"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`workspace-scale-${key}`} className="text-[11px] text-muted-foreground">
                      模考评分制
                    </Label>
                    <Select
                      value={scale}
                      onValueChange={(value) => value && setWorkspaceSubjectScoreScale(key, value as ScoreScaleId)}
                    >
                      <SelectTrigger id={`workspace-scale-${key}`} className="h-9 w-full">
                        <SelectValue>{SCORE_SCALE_META[scale].label}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {SCORE_SCALE_IDS.map((scaleId) => (
                          <SelectItem key={scaleId} value={scaleId}>
                            {SCORE_SCALE_META[scaleId].label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )
            })}
          </div>

          <DialogFooter className="mx-0 mb-0 shrink-0 border-t border-border px-4 py-3 sm:px-5">
            <Button type="button" onClick={() => setSubjectsDialogOpen(false)}>
              完成
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 弹窗 3：可选功能模块 */}
      <Dialog open={modulesDialogOpen} onOpenChange={setModulesDialogOpen}>
        <DialogContent className="flex max-h-[min(90dvh,46rem)] max-w-[calc(100vw-1.5rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(92vw,34rem)]">
          <DialogHeader className="shrink-0 border-b border-border py-4 pl-4 pr-12 sm:pl-5 sm:pr-12">
            <DialogTitle>可选功能模块</DialogTitle>
            <DialogDescription>
              关闭不需要的模块可保持侧栏与首页精简，已有学习记录不会被删除。
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 space-y-2 overflow-y-auto px-4 py-4 sm:px-5">
            {OPTIONAL_MODULE_IDS.map((moduleId) => {
              const meta = MODULE_META[moduleId]
              const checked = workspaceConfig.enabledModules[moduleId]
              return (
                <div
                  key={moduleId}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-background/70 px-3.5 py-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium leading-5 text-foreground">{meta.title}</p>
                    <p className="mt-0.5 text-xs leading-4 text-muted-foreground">{meta.description}</p>
                  </div>
                  <Switch
                    checked={checked}
                    onCheckedChange={(next) => setWorkspaceModuleEnabled(moduleId, next)}
                    aria-label={`显示${meta.title}`}
                  />
                </div>
              )
            })}
          </div>

          <DialogFooter className="mx-0 mb-0 shrink-0 flex-row items-center justify-between border-t border-border px-4 py-3 sm:justify-between sm:px-5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={resetWorkspaceConfig}
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              恢复默认
            </Button>
            <Button type="button" onClick={() => setModulesDialogOpen(false)}>
              完成
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
