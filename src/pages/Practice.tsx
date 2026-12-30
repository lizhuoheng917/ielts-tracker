import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PlusIcon } from 'lucide-react'
import type { PracticeType } from '@/lib/types'
import { PRACTICE_TYPE_OPTIONS } from '@/lib/constants'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/ui/page-header'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { PracticeFormDialog } from '@/features/practice/PracticeDialogs'
import { TabPanel } from '@/features/practice/PracticeTabPanel'
import { TYPE_COLOR_MAP } from '@/features/practice/practiceHelpers'
import { useWorkspaceConfig } from '@/features/workspace/useWorkspaceConfig'

const VALID_PRACTICE_TYPES: readonly PracticeType[] = ['reading', 'listening', 'writing', 'speaking']

function parseTabParam(value: string | null): PracticeType | null {
  if (value && (VALID_PRACTICE_TYPES as readonly string[]).includes(value)) {
    return value as PracticeType
  }
  return null
}

// ===== 主页面 =====
export default function Practice() {
  const workspaceConfig = useWorkspaceConfig()
  const [searchParams, setSearchParams] = useSearchParams()
  const tabParam = parseTabParam(searchParams.get('tab'))
  const activeTab: PracticeType = tabParam ?? 'reading'
  const [addDialogOpen, setAddDialogOpen] = useState(false)

  const handleTabChange = (nextTab: PracticeType) => {
    const nextParams = new URLSearchParams(searchParams)
    if (nextTab === 'reading') {
      nextParams.delete('tab')
    } else {
      nextParams.set('tab', nextTab)
    }
    setSearchParams(nextParams, { replace: true })
  }

  const openAddDialog = (type: PracticeType) => {
    handleTabChange(type)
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
        description={`按${PRACTICE_TYPE_OPTIONS.map((opt) => workspaceConfig.subjectLabels[opt.value]).join('、')}整理模拟考试，用筛选和分数变化定位下一轮训练重点。`}
        actions={(
          <Button
            type="button"
            onClick={() => openAddDialog(activeTab)}
            aria-label={`添加${workspaceConfig.subjectLabels[activeTab]}模考记录`}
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
        onValueChange={(v) => handleTabChange(v as PracticeType)}
        className="flex flex-col"
      >
        <TabsList variant="line" className="mb-2 w-full overflow-x-auto" aria-label="模考科目">
          {PRACTICE_TYPE_OPTIONS.map((opt) => {
            const label = workspaceConfig.subjectLabels[opt.value]
            return (
              <TabsTrigger
                key={opt.value}
                value={opt.value}
                aria-label={`${label}模考记录`}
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
                  {label}
                </span>
              </TabsTrigger>
            )
          })}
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
