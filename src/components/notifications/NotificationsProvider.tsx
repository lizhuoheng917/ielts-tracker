import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useNavigate } from 'react-router-dom'

import { useAuth } from '@/auth/authContext'
import {
  NotificationsContext,
  type NotificationsContextValue,
} from './notificationsContext'
import {
  ackAppNotification,
  clearNativeBackgroundAuth,
  consumePendingNotificationRoute,
  fetchAppNotifications,
  getNativeNotificationPermission,
  getNotificationDeviceId,
  isTimeInQuietHours,
  issuePushPullToken,
  loadCloudNotificationPreferences,
  loadLocalNotificationPreferences,
  postNativeRemoteNotification,
  requestNativeNotificationPermission,
  resolveNotificationActionTarget,
  revokePushPullToken,
  saveCloudNotificationPreferences,
  saveLocalNotificationPreferences,
  subscribeNotificationEvents,
  syncNativeBackgroundAuth,
  syncNativeNotificationSchedule,
  type AppInboxNotification,
  type NotificationPermissionStatus,
  type NotificationPreferences,
} from '@/lib/nativeNotifications'
import { isNativeApp } from '@/lib/nativeRuntime'
import {
  getWebNotificationSupport,
  requestWebNotificationPermission,
  showWebNotification,
  type WebNotificationSupport,
} from '@/lib/webNotifications'

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { status: authStatus, user } = useAuth()
  const navigate = useNavigate()
  const [prefs, setPrefs] = useState<NotificationPreferences>(() => loadLocalNotificationPreferences())
  const [permission, setPermission] = useState<NotificationPermissionStatus | null>(null)
  const [webSupport, setWebSupport] = useState<WebNotificationSupport>(() => getWebNotificationSupport())
  const [notifications, setNotifications] = useState<AppInboxNotification[]>([])
  const [inboxOpen, setInboxOpen] = useState(false)
  const [loadingInbox, setLoadingInbox] = useState(false)
  const [syncStatus, setSyncStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const deviceIdRef = useRef<string>(getNotificationDeviceId())
  const prevUserIdRef = useRef<string | null>(null)
  const lastInboxFetchAtRef = useRef(0)
  const prefsRef = useRef<NotificationPreferences>(prefs)
  prefsRef.current = prefs

  const handleDeepLink = useCallback((route: string) => {
    const target = resolveNotificationActionTarget(route)
    if (target.kind === 'inbox') {
      setInboxOpen(true)
      return
    }
    navigate(target.path)
  }, [navigate])

  const refreshPermission = useCallback(async () => {
    setWebSupport(getWebNotificationSupport())
    const next = await getNativeNotificationPermission()
    setPermission(next)
    return next
  }, [])

  const requestPermission = useCallback(async () => {
    const next = await requestNativeNotificationPermission()
    setPermission(next)
    if (next?.granted) {
      await syncNativeNotificationSchedule(prefs)
    }
    return next
  }, [prefs])

  const requestWebPermission = useCallback(async () => {
    const next = await requestWebNotificationPermission()
    setWebSupport(next)
    return next
  }, [])

  const refreshInbox = useCallback(async () => {
    if (authStatus !== 'signed-in' || !user?.id) {
      setNotifications([])
      return
    }
    setLoadingInbox(true)
    lastInboxFetchAtRef.current = Date.now()
    try {
      const list = await fetchAppNotifications({
        deviceId: deviceIdRef.current,
        includeHistory: true,
      })
      setNotifications(list)
      if (isNativeApp()) {
        for (const item of list) {
          if (item.isNew) {
            void postNativeRemoteNotification(item)
          }
        }
      } else {
        const support = getWebNotificationSupport()
        const currentPrefs = prefsRef.current
        const now = new Date()
        const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
        const quiet = isTimeInQuietHours(hhmm, currentPrefs)
        if (support.supported && support.permission === 'granted' && currentPrefs.masterEnabled) {
          for (const item of list) {
            if (!item.isNew || item.readAt) continue
            const urgent = Boolean(item.isTest || item.bypassQuietHours)
            if (quiet && !urgent) continue
            const allowed = urgent
              ? true
              : item.category === 'app_update'
                ? currentPrefs.appUpdateEnabled
                : item.category === 'study_reminder'
                  ? currentPrefs.dailyStudyEnabled
                  : currentPrefs.announcementsEnabled
            if (allowed) {
              void showWebNotification({
                title: item.title,
                body: item.body,
                tag: `lexi-tracker-inbox-${item.id}`,
                route: item.actionRoute,
              })
            }
          }
        }
      }
    } finally {
      setLoadingInbox(false)
    }
  }, [authStatus, user?.id])

  const updatePreferences = useCallback(async (patch: Partial<NotificationPreferences>) => {
    const next = saveLocalNotificationPreferences({
      ...prefs,
      ...patch,
      updatedAt: new Date().toISOString(),
    })
    setPrefs(next)
    await syncNativeNotificationSchedule(next)

    if (authStatus === 'signed-in' && user?.id) {
      setSyncStatus('saving')
      const ok = await saveCloudNotificationPreferences(user.id, next)
      setSyncStatus(ok ? 'saved' : 'error')
    }
  }, [authStatus, prefs, user?.id])

  const markAsRead = useCallback(async (item: AppInboxNotification) => {
    if (item.readAt) return
    const nowIso = new Date().toISOString()
    setNotifications((prev) => prev.map((n) => (n.id === item.id ? { ...n, readAt: nowIso, isNew: false } : n)))
    if (authStatus === 'signed-in' && user?.id) {
      await ackAppNotification(item.id, deviceIdRef.current, 'read')
    }
  }, [authStatus, user?.id])

  const openNotification = useCallback(async (item: AppInboxNotification) => {
    const nowIso = new Date().toISOString()
    setNotifications((prev) => prev.map((n) => (n.id === item.id ? { ...n, readAt: n.readAt ?? nowIso, clickedAt: nowIso, isNew: false } : n)))
    if (authStatus === 'signed-in' && user?.id) {
      await ackAppNotification(item.id, deviceIdRef.current, 'click')
    }
    setInboxOpen(false)
    handleDeepLink(item.actionRoute)
  }, [authStatus, handleDeepLink, user?.id])

  useEffect(() => {
    void refreshPermission()
    void syncNativeNotificationSchedule(prefs)

    const unsubscribe = subscribeNotificationEvents({
      onTapped: handleDeepLink,
      onPermissionChanged: (next) => setPermission(next),
    })

    const syncWebStatus = () => setWebSupport(getWebNotificationSupport())
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncWebStatus()
        if (isNativeApp()) void refreshPermission()
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('focus', syncWebStatus)

    void consumePendingNotificationRoute().then((route) => {
      if (route) handleDeepLink(route)
    })

    return () => {
      unsubscribe()
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('focus', syncWebStatus)
    }
  // Run once on mount to wire native listeners and initial schedule.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const currentUserId = authStatus === 'signed-in' && user?.id ? user.id : null
    const previousUserId = prevUserIdRef.current
    prevUserIdRef.current = currentUserId

    if (previousUserId && !currentUserId) {
      void revokePushPullToken(deviceIdRef.current)
      void clearNativeBackgroundAuth(deviceIdRef.current)
      setNotifications([])
      return
    }

    if (!currentUserId) return

    let cancelled = false
    const bootstrapAccountNotifications = async () => {
      const cloudPrefs = await loadCloudNotificationPreferences(currentUserId)
      if (!cancelled && cloudPrefs) {
        setPrefs(cloudPrefs)
        await syncNativeNotificationSchedule(cloudPrefs)
      }

      if (isNativeApp()) {
        const { supabase } = await import('@/lib/supabase')
        const sessionRes = supabase ? await supabase.auth.getSession() : null
        const accessToken = sessionRes?.data.session?.access_token ?? ''
        const pullToken = await issuePushPullToken(deviceIdRef.current)
        if (!cancelled) {
          await syncNativeBackgroundAuth({
            accessToken,
            pullToken,
            deviceId: deviceIdRef.current,
          })
        }
      }

      if (!cancelled) {
        await refreshInbox()
      }
    }

    void bootstrapAccountNotifications()
    return () => {
      cancelled = true
    }
  }, [authStatus, refreshInbox, user?.id])

  useEffect(() => {
    if (authStatus !== 'signed-in' || !user?.id) return
    const onForegroundResume = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastInboxFetchAtRef.current >= 30_000) {
        void refreshInbox()
      }
    }
    document.addEventListener('visibilitychange', onForegroundResume)
    return () => {
      document.removeEventListener('visibilitychange', onForegroundResume)
    }
  }, [authStatus, refreshInbox, user?.id])

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.readAt).length,
    [notifications],
  )

  const value = useMemo<NotificationsContextValue>(() => ({
    prefs,
    permission,
    webSupport,
    notifications,
    unreadCount,
    inboxOpen,
    loadingInbox,
    syncStatus,
    openInbox: () => {
      setInboxOpen(true)
      void refreshInbox()
    },
    closeInbox: () => setInboxOpen(false),
    updatePreferences,
    requestPermission,
    requestWebPermission,
    refreshPermission,
    refreshInbox,
    markAsRead,
    openNotification,
  }), [
    inboxOpen,
    loadingInbox,
    markAsRead,
    notifications,
    openNotification,
    permission,
    prefs,
    refreshInbox,
    refreshPermission,
    requestPermission,
    requestWebPermission,
    syncStatus,
    unreadCount,
    updatePreferences,
    webSupport,
  ])

  return (
    <NotificationsContext.Provider value={value}>
      {children}
    </NotificationsContext.Provider>
  )
}
