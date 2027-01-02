import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { RouteFallback } from '@/components/navigation/RouteFallback'
import { TrackerLoadingView } from '@/components/loading/TrackerLoadingView'

describe('TrackerLoadingView', () => {
  it('renders fullscreen brand emblem and title without premature slow-wait controls', () => {
    const html = renderToStaticMarkup(
      <TrackerLoadingView
        title="正在恢复你的学习空间…"
        subtitle="正在连接云端与本机记录"
      />,
    )

    expect(html).toContain('role="status"')
    expect(html).toContain('aria-busy="true"')
    expect(html).toContain('data-brand-mark="true"')
    expect(html).toContain('Lexi Tracker')
    expect(html).toContain('正在恢复你的学习空间…')
    expect(html).toContain('正在连接云端与本机记录')
    expect(html).not.toContain('刷新页面')
    expect(html).not.toContain('边缘节点连接稍慢')
  })

  it('renders inline route fallback with unique gradient IDs across multiple instances', () => {
    const html = renderToStaticMarkup(
      <>
        <RouteFallback />
        <TrackerLoadingView variant="inline" title="加载另一模块…" />
      </>,
    )

    expect(html).toContain('正在加载页面…')
    expect(html).toContain('加载另一模块…')
    const gradientIds = [...html.matchAll(/<linearGradient id="([^"]+)"/g)].map(match => match[1])
    expect(gradientIds).toHaveLength(2)
    expect(new Set(gradientIds).size).toBe(2)
  })
})
