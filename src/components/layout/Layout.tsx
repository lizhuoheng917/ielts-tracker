import { Suspense, useEffect, useRef } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { MobileNav } from './MobileNav'
import { AiGenerationStatusNotice } from '@/components/ai/AiGenerationStatusNotice'
import { PwaInstallCard, PwaOfflineBanner, PwaUpdateBanner } from '@/components/pwa/PwaBanners'
import { RouteFallback } from '@/components/navigation/RouteFallback'
import { getPageTitle, scheduleIdleRoutePreload } from '@/app/navigation'

export function Layout() {
  const { pathname } = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  const initialPathnameRef = useRef(pathname)
  const pageTitle = getPageTitle(pathname)

  useEffect(() => scheduleIdleRoutePreload(initialPathnameRef.current), [])

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
    document.title = `${pageTitle} · Lexi Tracker`

    const focusFrame = window.requestAnimationFrame(() => {
      mainRef.current?.focus({ preventScroll: true })
    })

    return () => window.cancelAnimationFrame(focusFrame)
  }, [pageTitle, pathname])

  return (
    <div className="min-h-[100dvh] overflow-x-clip bg-background overscroll-y-contain">
      <a
        href="#main-content"
        className="sr-only z-[100] rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-lg focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        跳到主要内容
      </a>

      <div
        className="pointer-events-none fixed inset-0 -z-0 bg-[radial-gradient(circle_at_top_right,oklch(0.65_0.2_275/0.08),transparent_38rem)]"
        aria-hidden="true"
      />

      <div className="hidden min-[900px]:block">
        <Sidebar />
      </div>

      <main
        ref={mainRef}
        id="main-content"
        tabIndex={-1}
        aria-label={pageTitle}
        className="relative min-h-[100dvh] pt-[calc(4rem+env(safe-area-inset-top))] min-[900px]:ml-64 min-[900px]:pt-0"
      >
        <div className="mx-auto max-w-6xl p-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] sm:p-6 sm:pb-[calc(6.5rem+env(safe-area-inset-bottom))] min-[900px]:pb-8 lg:p-8">
          <PwaOfflineBanner />
          <PwaInstallCard />
          <Suspense fallback={<RouteFallback />}>
            <div key={pathname} className="route-page">
              <Outlet />
            </div>
          </Suspense>
        </div>
      </main>

      <div className="min-[900px]:hidden">
        <MobileNav />
      </div>

      <PwaUpdateBanner />
      <AiGenerationStatusNotice />
    </div>
  )
}
