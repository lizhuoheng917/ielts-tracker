import { cn } from '@/lib/utils'
import {
  IELTS_SCORE_SLIDER_MAX,
  normalizeIeltsScore,
  scoreToSliderIndex,
  sliderIndexToScore,
} from '@/lib/practiceRecordView'

// ===== 雅思分数滑轴组件（方案 B：极简 + 端点提示） =====
export function IeltsScoreSlider({
  id,
  value,
  onChange,
}: {
  id: string
  value: number
  onChange: (score: number) => void
}) {
  // 内部步进值：0~17 对应分数 0, 1, 1.5, 2, 2.5 ... 9
  const normalizedScore = normalizeIeltsScore(value) ?? 0
  const stepIndex = scoreToSliderIndex(normalizedScore)

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const idx = parseInt(e.target.value, 10)
    onChange(sliderIndexToScore(idx))
  }

  const displayScore = normalizedScore > 0
    ? (Number.isInteger(normalizedScore) ? normalizedScore.toString() : normalizedScore.toFixed(1))
    : '未评分'

  return (
    <div className="flex flex-col gap-3">
      {/* 标签行：提示文字 + 实时分数徽章 */}
      <div className="flex items-center justify-between">
        <span className="text-[13px] text-muted-foreground">雅思分数</span>
        <span
          className={cn(
            'inline-flex items-center gap-1 text-sm font-semibold px-3 py-1 rounded-md min-w-[4rem] justify-center transition-all',
            normalizedScore > 0
              ? 'bg-primary/10 text-primary'
              : 'bg-muted text-muted-foreground'
          )}
        >
          <span>雅思</span>
          <span className="tabular-nums">{displayScore}</span>
        </span>
      </div>

      {/* 滑轨：容器+轨道层+滑块层，确保轨道在所有浏览器中可见 */}
      <div className="relative h-7 flex items-center">
        {/* 轨道背景（独立层，确保始终可见） */}
        <div className="absolute inset-x-0 h-1.5 rounded-full bg-muted-foreground/20" />
        {/* 输入滑块（透明背景，只显示拖拽按钮） */}
        <input
          id={id}
          type="range"
          min={0}
          max={IELTS_SCORE_SLIDER_MAX}
          step={1}
          value={stepIndex}
          onChange={handleChange}
          className="relative w-full h-7 appearance-none cursor-pointer bg-transparent z-10
            [&::-webkit-slider-container]:h-7 [&::-webkit-slider-container]:flex [&::-webkit-slider-container]:items-center
            [&::-webkit-slider-track]:h-0 [&::-webkit-slider-track]:bg-transparent
            [&::-webkit-slider-thumb]:appearance-none
            [&::-webkit-slider-thumb]:w-6 [&::-webkit-slider-thumb]:h-6
            [&::-webkit-slider-thumb]:rounded-full
            [&::-webkit-slider-thumb]:bg-primary
            [&::-webkit-slider-thumb]:border-[3px] [&::-webkit-slider-thumb]:border-background
            [&::-webkit-slider-thumb]:shadow-md
            [&::-webkit-slider-thumb]:transition-transform [&::-webkit-slider-thumb]:hover:scale-110 [&::-webkit-slider-thumb]:active:scale-95
            [&::-moz-range-track]:h-0 [&::-moz-range-track]:bg-transparent
            [&::-moz-range-thumb]:w-6 [&::-moz-range-thumb]:h-6
            [&::-moz-range-thumb]:rounded-full
            [&::-moz-range-thumb]:bg-primary
            [&::-moz-range-thumb]:border-[3px] [&::-moz-range-thumb]:border-background
            [&::-moz-range-thumb]:shadow-md
            [&::-moz-range-thumb]:cursor-pointer"
          aria-valuetext={displayScore}
        />
      </div>

      {/* 端点提示 */}
      <div className="flex justify-between -mt-1">
        <span className="text-[11px] text-muted-foreground/60">未评分</span>
        <span className="text-[11px] text-muted-foreground/60">9</span>
      </div>
    </div>
  )
}
