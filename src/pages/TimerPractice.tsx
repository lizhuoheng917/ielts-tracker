import { useState } from 'react'
import { Clock3, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/ui/page-header'
import { RecordFormDialog } from '@/features/timer/TimerDialogs'
import { RecordList } from '@/features/timer/TimerRecordList'
import { StatsSummary, TimerSection } from '@/features/timer/TimerSection'

// ===== 主页面 =====
export default function TimerPractice() {
  const [manualRecordOpen, setManualRecordOpen] = useState(false)

  return (
    <div className="flex h-full flex-col overflow-y-auto pb-4">
      <div className="animate-stagger-up stagger-1">
        <PageHeader
          eyebrow="Focused practice"
          title="计时练习"
          description="用结构化计时保持专注，并把每一次练习沉淀为可检索的学习记录。"
          icon={<Clock3 />}
          actions={(
            <Button type="button" onClick={() => setManualRecordOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              手动添加记录
            </Button>
          )}
        />
      </div>

      {/* 计时器主区域：核心任务优先出现在首屏 */}
      <div className="mt-5 animate-stagger-up stagger-2">
        <TimerSection />
      </div>

      {/* 统计摘要 */}
      <div className="mt-1 animate-stagger-up stagger-3">
        <StatsSummary />
      </div>

      {/* 练习记录列表 */}
      <div className="mt-5 flex-1 animate-stagger-up stagger-4">
        <RecordList onAdd={() => setManualRecordOpen(true)} />
      </div>

      <RecordFormDialog
        open={manualRecordOpen}
        onOpenChange={setManualRecordOpen}
        defaultSubject="general"
        defaultDuration={25 * 60}
      />
    </div>
  )
}
