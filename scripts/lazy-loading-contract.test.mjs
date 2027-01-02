import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

describe('Tracker lazy-loading boot splash contract', () => {
  it('preserves pre-JS boot splash, escalation hooks, and PWA metadata in index.html', () => {
    const indexHtml = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
    const renderAppSource = readFileSync(new URL('../src/renderApp.tsx', import.meta.url), 'utf8')
    const authScreenSource = readFileSync(new URL('../src/auth/TrackerAuthScreen.tsx', import.meta.url), 'utf8')
    const loadingSource = readFileSync(new URL('../src/components/loading/TrackerLoadingView.tsx', import.meta.url), 'utf8')

    expect(indexHtml).toContain('class="tracker-boot-splash"')
    expect(indexHtml).toContain('id="tracker-boot-hint"')
    expect(indexHtml).toContain('id="tracker-boot-actions"')
    expect(indexHtml).toContain('ielts-tracker:settings')
    expect(indexHtml).toContain('__LEXI_TRACKER_CLEAR_BOOT_TIMERS__')
    expect(indexHtml).toContain('window.location.reload()')
    expect(indexHtml).toContain('prefers-reduced-motion: reduce')
    expect(indexHtml).toContain('name="apple-mobile-web-app-capable" content="yes"')
    expect(indexHtml).toContain('name="apple-mobile-web-app-title" content="Lexi Tracker"')
    expect(indexHtml).toContain('href="/manifest.webmanifest"')
    expect(indexHtml).toContain('href="/brand/apple-touch-icon.png"')

    expect(renderAppSource).toContain('__LEXI_TRACKER_CLEAR_BOOT_TIMERS__')
    expect(authScreenSource).toContain('TrackerLoadingView')
    expect(loadingSource).toContain('slowDelayMs = 5000')
    expect(loadingSource).toContain('timeoutDelayMs = 11000')
    expect(loadingSource).toContain('navigator.onLine')
    expect(loadingSource).toContain('边缘节点连接稍慢')
    expect(loadingSource).toContain('当前网络似乎已断开')
    expect(loadingSource).toContain('onRetry')
    expect(loadingSource).toContain('window.location.reload()')
  })
})
