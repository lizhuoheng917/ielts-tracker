import { useEffect, useState } from 'react'
import { PlusIcon } from 'lucide-react'
import type { PracticeType } from '@/lib/types'
import { PRACTICE_TYPE_OPTIONS } from '@/lib/constants'
import { cn } from '@/lib/utils'
import { useAiArtifactAccess } from '@/ai/useAiArtifactAccess'
import {
  learnerAiTaskKey,
  learnerAiTaskScopeKey,
  useLearnerAiTaskState,
} from '@/ai/learnerAiTaskCoordinator'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/ui/page-header'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { PracticeFormDialog } from '@/features/practice/PracticeDialogs'
import { TabPanel } from '@/features/practice/PracticeTabPanel'
import { TYPE_COLOR_MAP, TYPE_LABEL_MAP } from '@/features/practice/practiceHelpers'

// ===== 主页面 =====
export default function Practice() {
  const [activeTab, setActiveTab] = useState<PracticeType>('reading')
  const [addDialogOpen, setAddDialogOpen] = useState(false)
  const artifactAccess = useAiArtifactAccess()
  const scopeKey = learnerAiTaskScopeKey(artifactAccess)
  const writingTaskKey = scopeKey
    ? learnerAiTaskKey('writing_feedback', scopeKey, 'practice-writing')
    : null
  const { openRequestedTaskKey } = useLearnerAiTaskState()

  useEffect(() => {
    if (writingTaskKey && openRequestedTaskKey === writingTaskKey) setActiveTab('writing')
  }, [openRequestedTaskKey, writingTaskKey])

  const openAddDialog = (type: PracticeType) => {
    setActiveTab(type)
    setAddDialogOpen(true)
  }

  // 动态 Tab 样式：为每个 Tab 自定义底部指示器颜色
  const tabStyle = (type: PracticeType) => ({
    '--tab-color': TYPE_COLOR_MAP[type],
  }) as React.CSSProperties

  return (
    <div className="space-y-5 md:space-y-6">
      <PageHeader
        eyebrow="Mock test log"
        title="模考记录"
        description="按听说读写整理模拟考试，用筛选和分数变化定位下一轮训练重点。"
        actions={(
          <Button
            type="button"
            onClick={() => openAddDialog(activeTab)}
            aria-label={`添加${TYPE_LABEL_MAP[activeTab]}模考记录`}
            className="w-full sm:w-auto"
          >
            <PlusIcon className="h-4 w-4" aria-hidden="true" />
            添加模考
          </Button>
        )}
      />

      {/* Tabs 区域 */}
      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as PracticeType)}
        className="flex flex-col"
      >
        <TabsList variant="line" className="mb-2 w-full overflow-x-auto" aria-label="雅思模考科目">
          {PRACTICE_TYPE_OPTIONS.map((opt) => (
            <TabsTrigger
              key={opt.value}
              value={opt.value}
              aria-label={`${opt.label}模考记录`}
              className={cn(
                'data-active:text-foreground px-3 md:px-4 py-1.5 text-sm md:text-base',
                'transition-colors transition-transform whitespace-nowrap active:scale-95'
              )}
              style={tabStyle(opt.value as PracticeType)}
            >
              <span
                className={cn(
                  'transition-colors',
                  activeTab === opt.value && 'font-semibold'
                )}
                style={{
                  color: activeTab === opt.value ? opt.color : undefined,
                }}
              >
                {opt.label}
              </span>
            </TabsTrigger>
          ))}
        </TabsList>

        {PRACTICE_TYPE_OPTIONS.map((opt) => (
          <TabsContent key={opt.value} value={opt.value} className="flex-1" keepMounted>
            <TabPanel
              type={opt.value as PracticeType}
              onAdd={() => openAddDialog(opt.value as PracticeType)}
            />
          </TabsContent>
        ))}
      </Tabs>

      {/* 添加练习弹窗（从顶部按钮触发，可选择科目） */}
      <PracticeFormDialog
        open={addDialogOpen}
        onOpenChange={setAddDialogOpen}
        editRecord={null}
        defaultType={activeTab}
      />

      {/* 注入全局样式：Tab 指示器颜色 */}
      <style>{`
        [data-variant="line"] [data-active]::after {
          background-color: var(--tab-color, var(--foreground)) !important;
          opacity: 1 !important;
        }
      `}</style>
    </div>
  )
}
