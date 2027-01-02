import { createContext, useContext } from 'react'

import type {
  AppInboxNotification,
  NotificationPermissionStatus,
  NotificationPreferences,
} from '@/lib/nativeNotifications'
import type { WebNotificationSupport } from '@/lib/webNotifications'

export interface NotificationsContextValue {
  prefs: NotificationPreferences
  permission: NotificationPermissionStatus | null
  webSupport: WebNotificationSupport
  notifications: AppInboxNotification[]
  unreadCount: number
  inboxOpen: boolean
  loadingInbox: boolean
  syncStatus: 'idle' | 'saving' | 'saved' | 'error'
  openInbox: () => void
  closeInbox: () => void
  updatePreferences: (patch: Partial<NotificationPreferences>) => Promise<void>
  requestPermission: () => Promise<NotificationPermissionStatus | null>
  requestWebPermission: () => Promise<WebNotificationSupport>
  refreshPermission: () => Promise<NotificationPermissionStatus | null>
  refreshInbox: () => Promise<void>
  markAsRead: (item: AppInboxNotification) => Promise<void>
  openNotification: (item: AppInboxNotification) => Promise<void>
}

export const NotificationsContext = createContext<NotificationsContextValue | null>(null)

export function useNotifications(): NotificationsContextValue {
  const ctx = useContext(NotificationsContext)
  if (!ctx) {
    throw new Error('useNotifications must be used within NotificationsProvider')
  }
  return ctx
}
