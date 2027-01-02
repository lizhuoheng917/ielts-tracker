import { TrackerLoadingView } from '@/components/loading/TrackerLoadingView'

export function RouteFallback() {
  return (
    <TrackerLoadingView
      variant="inline"
      title="正在加载页面…"
      subtitle="边缘节点资源加载中，请稍候"
    />
  )
}
