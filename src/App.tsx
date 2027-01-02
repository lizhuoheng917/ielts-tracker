import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Layout } from '@/components/layout/Layout'
import { useSettingsStore } from '@/stores/settingsStore'
import { useEffect } from 'react'
import { appRoutes, WritingFeedbackPage } from '@/app/navigation'
import { NotFoundRoute } from '@/components/navigation/NotFoundRoute'
import { AiArtifactAccessBridge } from '@/components/ai/AiArtifactAccessBridge'
import { NativeUpdateDialog } from '@/components/native/NativeUpdateDialog'
import { NativeWebOtaBanner } from '@/components/native/NativeWebOtaBanner'
import { FocusTimerNativeBridge } from '@/components/native/FocusTimerNativeBridge'
import { initNativeWebOtaListener } from '@/lib/nativeWebOta'
import { NotificationsProvider } from '@/components/notifications/NotificationsProvider'
import { NotificationsInboxDialog } from '@/components/notifications/NotificationsInboxDialog'
import { NotificationPermissionGuideModal } from '@/components/notifications/NotificationPermissionGuideModal'
import { TrackerShadowSyncBridge } from '@/components/sync/TrackerShadowSyncBridge'
import { WorkspaceConfigSyncBridge } from '@/features/workspace/WorkspaceConfigSyncBridge'
import { OnboardingProvider } from '@/features/onboarding/OnboardingProvider'
import { initNativeShell } from '@/lib/nativeRuntime'
import { useAuth } from '@/auth/authContext'
import { authModeForPath, safeAuthReturnPath } from '@/auth/authRouting'
import { shouldHandleTrackerEmailConfirmation } from '@/auth/emailConfirmation'
import {
  TrackerAuthLoading,
  TrackerAuthScreen,
  TrackerEmailConfirmationScreen,
  TrackerUpdatePasswordScreen,
} from '@/auth/TrackerAuthScreen'

function ThemeHandler() {
  const theme = useSettingsStore((s) => s.theme)

  useEffect(() => {
    const applyTheme = () => {
      let isDark = theme === 'dark'
      if (theme === 'system') {
        isDark = window.matchMedia('(prefers-color-scheme: dark)').matches
      }
      document.documentElement.classList.toggle('dark', isDark)
      const themeColor = isDark ? '#0d1017' : '#f9fafb'
      document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
        meta.removeAttribute('media')
        meta.setAttribute('content', themeColor)
      })
    }

    applyTheme()

    if (theme === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)')
      mq.addEventListener('change', applyTheme)
      return () => mq.removeEventListener('change', applyTheme)
    }
  }, [theme])

  return null
}

function TrackerWorkspace() {
  return (
    <NotificationsProvider>
      <OnboardingProvider>
        <AiArtifactAccessBridge />
        <FocusTimerNativeBridge />
        <TrackerShadowSyncBridge />
        <WorkspaceConfigSyncBridge />
        <Routes>
          <Route element={<Layout />}>
            {appRoutes.map(({ path, Page }) => (
              <Route key={path} path={path} element={<Page />} />
            ))}
            <Route path="/exam/writing" element={<WritingFeedbackPage />} />
            <Route path="*" element={<NotFoundRoute />} />
          </Route>
        </Routes>
        <NotificationsInboxDialog />
        <NotificationPermissionGuideModal />
      </OnboardingProvider>
    </NotificationsProvider>
  )
}

function AuthGate() {
  const { status, guestMode, recoveryMode } = useAuth()
  const location = useLocation()
  const isPublicAuthPage = location.pathname === '/login'
    || location.pathname === '/register'
    || location.pathname === '/forgot-password'

  if (shouldHandleTrackerEmailConfirmation(location)) return <TrackerEmailConfirmationScreen />
  if (recoveryMode) return <TrackerUpdatePasswordScreen />
  if (status === 'initializing') return <TrackerAuthLoading />
  if (isPublicAuthPage && status !== 'signed-in') {
    return <TrackerAuthScreen initialMode={authModeForPath(location.pathname)} />
  }

  const appAccessible = status === 'signed-in'
    || guestMode
    || status === 'unconfigured'
    || status === 'misconfigured'
    || status === 'unavailable'

  if (!appAccessible) {
    const returnTo = safeAuthReturnPath(`${location.pathname}${location.search}${location.hash}`)
    return <Navigate to={`/login?returnTo=${encodeURIComponent(returnTo)}`} replace />
  }

  if (isPublicAuthPage) return <Navigate to="/" replace />
  return <TrackerWorkspace />
}

function App() {
  useEffect(() => initNativeShell(), [])
  useEffect(() => initNativeWebOtaListener(), [])

  return (
    <BrowserRouter>
      <ThemeHandler />
      <AuthGate />
      <NativeUpdateDialog />
      <NativeWebOtaBanner />
    </BrowserRouter>
  )
}

export default App
