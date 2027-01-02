import { registerPlugin } from '@capacitor/core'

import { authConfiguration } from '@/auth/runtimeConfiguration'
import { isNativeApp } from '@/lib/nativeRuntime'

export const NOTIFICATION_PRODUCT = 'tracker' as const
export const NOTIFICATION_PREFS_STORAGE_KEY = 'lexi-tracker-notif-prefs-v1'
export const NOTIFICATION_DEVICE_ID_STORAGE_KEY = 'lexi-tracker-notif-device-id-v1'
export const PUSH_PULL_TOKEN_STORAGE_KEY = 'lexi-tracker-push-pull-token-v1'
export const NOTIFICATION_PROMPTED_VERSION_KEY = 'lexi-tracker-notif-prompted-version-v1'

export const NOTIFICATION_CHANNELS = {
  dailyStudy: 'ch_daily_study_v2',
  streakGuard: 'ch_streak_guard_v2',
  appUpdate: 'ch_app_update_v2',
  announcements: 'ch_announcements_v2',
} as const

export type NotificationChannelId = (typeof NOTIFICATION_CHANNELS)[keyof (typeof NOTIFICATION_CHANNELS)]
export type NotificationDeepLinkRoute = 'home' | 'study' | 'words' | 'update' | 'inbox'
export type AppInboxNotificationCategory = 'app_update' | 'study_reminder' | 'wordbook_release' | 'system_notice'

export interface AppInboxNotification {
  id: string
  category: AppInboxNotificationCategory
  title: string
  body: string
  actionRoute: NotificationDeepLinkRoute
  isTest: boolean
  bypassQuietHours?: boolean
  scheduledAt: string
  expiresAt: string
  isNew: boolean
  deliveredAt: string
  readAt: string | null
  clickedAt: string | null
}

export interface NotificationPreferences {
  masterEnabled: boolean
  quietHoursEnabled: boolean
  quietStartTime: string
  quietEndTime: string
  dailyStudyEnabled: boolean
  dailyStudyTime: string
  dailyStudyWeekdays: number[]
  skipWhenCompleted: boolean
  privacyHideDetails: boolean
  streakGuardEnabled: boolean
  streakGuardTime: string
  appUpdateEnabled: boolean
  announcementsEnabled: boolean
  timezone: string
  updatedAt?: string
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  masterEnabled: true,
  quietHoursEnabled: true,
  quietStartTime: '22:30',
  quietEndTime: '08:00',
  dailyStudyEnabled: true,
  dailyStudyTime: '20:00',
  dailyStudyWeekdays: [1, 2, 3, 4, 5, 6, 7],
  skipWhenCompleted: true,
  privacyHideDetails: false,
  streakGuardEnabled: true,
  streakGuardTime: '21:30',
  appUpdateEnabled: true,
  announcementsEnabled: true,
  timezone: 'Asia/Shanghai',
}

export interface NotificationPermissionStatus {
  granted: boolean
  canRequest: boolean
  systemEnabled: boolean
  channelsBlocked?: boolean
  blockedChannels?: string[]
  sdkInt: number
  ignoringBatteryOptimizations?: boolean
  canScheduleExactAlarms?: boolean
  networkConnected?: boolean
  networkType?: string
  networkMetered?: boolean
}

export type NativeHapticStyle = 'light' | 'medium' | 'success' | 'warning' | 'error'

export interface ScheduledLocalNotification {
  id: number
  channelId: NotificationChannelId
  title: string
  body: string
  route: NotificationDeepLinkRoute
  triggerAtMs: number
}

type AppNotificationsPluginInterface = {
  getPermissionStatus(): Promise<NotificationPermissionStatus>
  requestPermission(): Promise<NotificationPermissionStatus>
  openSystemSettings(): Promise<{ opened: boolean }>
  requestIgnoreBatteryOptimizations(): Promise<{ opened: boolean; ignoringBatteryOptimizations: boolean }>
  openExactAlarmSettings(): Promise<{ opened: boolean; canScheduleExactAlarms: boolean }>
  triggerHaptic(options: { style: NativeHapticStyle }): Promise<{ played: boolean }>
  syncPreferences(options: { prefs: string }): Promise<{ synced: boolean }>
  scheduleLocalNotifications(options: { items: ScheduledLocalNotification[] }): Promise<{ scheduled: number }>
  cancelAllLocalNotifications(): Promise<{ cancelled: boolean }>
  postUpdateNotification(options: { versionCode: number; versionName: string; body: string }): Promise<{ posted: boolean; reason: string }>
  consumePendingRoute(): Promise<{ route: string }>
  syncBackgroundAuth(options: {
    supabaseUrl: string
    supabaseKey: string
    accessToken: string
    pullToken?: string
    deviceId: string
  }): Promise<{ synced: boolean }>
  postRemoteNotification(options: {
    id: string
    category: string
    title: string
    body: string
    actionRoute: string
    isTest: boolean
    bypassQuietHours?: boolean
  }): Promise<{ posted: boolean; reason: string }>
  addListener(
    eventName: 'notificationTapped',
    listenerFunc: (event: { route: string }) => void,
  ): Promise<{ remove: () => Promise<void> }>
  addListener(
    eventName: 'permissionChanged',
    listenerFunc: (event: NotificationPermissionStatus) => void,
  ): Promise<{ remove: () => Promise<void> }>
}

const AppNotifications = registerPlugin<AppNotificationsPluginInterface>('AppNotifications')
const TIME_PATTERN = /^([01][0-9]|2[0-3]):[0-5][0-9]$/

function detectTimezone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (typeof tz === 'string' && tz.trim()) return tz.trim().slice(0, 64)
  } catch {
    // Fallback below.
  }
  return 'Asia/Shanghai'
}

export function parseTimeToMinutes(hhmm: string): number | null {
  if (!TIME_PATTERN.test(hhmm)) return null
  const [hourStr, minuteStr] = hhmm.split(':')
  const hour = Number(hourStr)
  const minute = Number(minuteStr)
  if (!Number.isInteger(hour) || !Number.isInteger(minute)) return null
  return hour * 60 + minute
}

export function normalizeNotificationPreferences(raw: unknown): NotificationPreferences {
  const rec = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const sanitizeTime = (value: unknown, fallback: string) =>
    typeof value === 'string' && TIME_PATTERN.test(value.trim()) ? value.trim() : fallback

  const rawWeekdays = Array.isArray(rec.dailyStudyWeekdays)
    ? rec.dailyStudyWeekdays
    : DEFAULT_NOTIFICATION_PREFERENCES.dailyStudyWeekdays
  const weekdays = Array.from(
    new Set(
      rawWeekdays
        .map((item) => Number(item))
        .filter((item) => Number.isInteger(item) && item >= 1 && item <= 7),
    ),
  ).sort((a, b) => a - b)

  return {
    masterEnabled: typeof rec.masterEnabled === 'boolean' ? rec.masterEnabled : DEFAULT_NOTIFICATION_PREFERENCES.masterEnabled,
    quietHoursEnabled: typeof rec.quietHoursEnabled === 'boolean' ? rec.quietHoursEnabled : DEFAULT_NOTIFICATION_PREFERENCES.quietHoursEnabled,
    quietStartTime: sanitizeTime(rec.quietStartTime, DEFAULT_NOTIFICATION_PREFERENCES.quietStartTime),
    quietEndTime: sanitizeTime(rec.quietEndTime, DEFAULT_NOTIFICATION_PREFERENCES.quietEndTime),
    dailyStudyEnabled: typeof rec.dailyStudyEnabled === 'boolean' ? rec.dailyStudyEnabled : DEFAULT_NOTIFICATION_PREFERENCES.dailyStudyEnabled,
    dailyStudyTime: sanitizeTime(rec.dailyStudyTime, DEFAULT_NOTIFICATION_PREFERENCES.dailyStudyTime),
    dailyStudyWeekdays: weekdays.length > 0 ? weekdays : [...DEFAULT_NOTIFICATION_PREFERENCES.dailyStudyWeekdays],
    skipWhenCompleted: typeof rec.skipWhenCompleted === 'boolean' ? rec.skipWhenCompleted : DEFAULT_NOTIFICATION_PREFERENCES.skipWhenCompleted,
    privacyHideDetails: typeof rec.privacyHideDetails === 'boolean' ? rec.privacyHideDetails : DEFAULT_NOTIFICATION_PREFERENCES.privacyHideDetails,
    streakGuardEnabled: typeof rec.streakGuardEnabled === 'boolean' ? rec.streakGuardEnabled : DEFAULT_NOTIFICATION_PREFERENCES.streakGuardEnabled,
    streakGuardTime: sanitizeTime(rec.streakGuardTime, DEFAULT_NOTIFICATION_PREFERENCES.streakGuardTime),
    appUpdateEnabled: typeof rec.appUpdateEnabled === 'boolean' ? rec.appUpdateEnabled : DEFAULT_NOTIFICATION_PREFERENCES.appUpdateEnabled,
    announcementsEnabled: typeof rec.announcementsEnabled === 'boolean' ? rec.announcementsEnabled : DEFAULT_NOTIFICATION_PREFERENCES.announcementsEnabled,
    timezone: typeof rec.timezone === 'string' && rec.timezone.trim() ? rec.timezone.trim().slice(0, 64) : detectTimezone(),
    updatedAt: typeof rec.updatedAt === 'string' ? rec.updatedAt : undefined,
  }
}

export function isTimeInQuietHours(hhmm: string, prefs: NotificationPreferences): boolean {
  if (!prefs.quietHoursEnabled) return false
  const target = parseTimeToMinutes(hhmm)
  const start = parseTimeToMinutes(prefs.quietStartTime)
  const end = parseTimeToMinutes(prefs.quietEndTime)
  if (target === null || start === null || end === null || start === end) return false
  if (start < end) return target >= start && target < end
  return target >= start || target < end
}

/** Maps a notification actionRoute string to an in-app React Router path (or opens inbox). */
export function resolveNotificationActionTarget(route: string): { kind: 'inbox' } | { kind: 'route'; path: string } {
  const normalized = route.trim().toLowerCase()
  if (normalized === 'inbox') return { kind: 'inbox' }
  if (normalized === 'timer') return { kind: 'route', path: '/timer' }
  if (normalized === 'study' || normalized === 'plans') return { kind: 'route', path: '/plans' }
  if (normalized === 'words') return { kind: 'route', path: '/words' }
  if (normalized === 'update' || normalized === 'settings') return { kind: 'route', path: '/settings' }
  return { kind: 'route', path: '/' }
}

/** Builds up to 7 days of local Android reminder alarms respecting weekdays, quiet hours, and privacy mode. */
export function buildLocalNotificationSchedule(
  prefs: NotificationPreferences,
  now: Date = new Date(),
  context?: { todayCompleted?: boolean; currentStreak?: number },
): ScheduledLocalNotification[] {
  if (!prefs.masterEnabled) return []
  const items: ScheduledLocalNotification[] = []
  const nowMs = now.getTime()

  const addDaily = (
    offsetDays: number,
    idBase: number,
    channelId: NotificationChannelId,
    timeStr: string,
    title: string,
    body: string,
    route: NotificationDeepLinkRoute,
    requireWeekday: boolean,
  ) => {
    const minutes = parseTimeToMinutes(timeStr)
    if (minutes === null) return
    if (isTimeInQuietHours(timeStr, prefs)) return
    const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays, Math.floor(minutes / 60), minutes % 60, 0, 0)
    if (target.getTime() <= nowMs + 15_000) return
    if (offsetDays === 0 && prefs.skipWhenCompleted && context?.todayCompleted) return
    const jsDay = target.getDay()
    const isoWeekday = jsDay === 0 ? 7 : jsDay
    if (requireWeekday && !prefs.dailyStudyWeekdays.includes(isoWeekday)) return
    items.push({
      id: idBase + offsetDays,
      channelId,
      title,
      body,
      route,
      triggerAtMs: target.getTime(),
    })
  }

  for (let day = 0; day < 7; day += 1) {
    if (prefs.dailyStudyEnabled) {
      addDaily(
        day,
        2100,
        NOTIFICATION_CHANNELS.dailyStudy,
        prefs.dailyStudyTime,
        'Lexi Tracker · 备考提醒',
        prefs.privacyHideDetails ? '你有一条新的备考计划等待处理。' : '到点继续今日雅思备考计划，保持稳定节奏。',
        'study',
        true,
      )
    }
    if (prefs.streakGuardEnabled) {
      const streak = context?.currentStreak ?? 0
      const body = prefs.privacyHideDetails
        ? '别忘了完成今天的打卡记录。'
        : streak > 0
          ? `你已连续备考 ${streak} 天，睡前花几分钟完成今日记录即可保住连胜。`
          : '今天还没有学习记录，花 5 分钟完成一次专注练习开启连胜吧。'
      addDaily(
        day,
        2200,
        NOTIFICATION_CHANNELS.streakGuard,
        prefs.streakGuardTime,
        'Lexi Tracker · 断签保护',
        body,
        'home',
        false,
      )
    }
  }
  return items
}

export function getNotificationDeviceId(): string {
  try {
    if (typeof localStorage === 'undefined') return isNativeApp() ? 'android' : 'web'
    const existing = localStorage.getItem(NOTIFICATION_DEVICE_ID_STORAGE_KEY)?.trim()
    if (existing) return existing
    const created = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `${isNativeApp() ? 'android' : 'web'}-${crypto.randomUUID()}`
      : `${isNativeApp() ? 'android' : 'web'}-${Date.now()}`
    localStorage.setItem(NOTIFICATION_DEVICE_ID_STORAGE_KEY, created)
    return created
  } catch {
    return isNativeApp() ? 'android' : 'web'
  }
}

export function loadLocalNotificationPreferences(): NotificationPreferences {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_NOTIFICATION_PREFERENCES, timezone: detectTimezone() }
    const raw = localStorage.getItem(NOTIFICATION_PREFS_STORAGE_KEY)
    if (!raw) return { ...DEFAULT_NOTIFICATION_PREFERENCES, timezone: detectTimezone() }
    return normalizeNotificationPreferences(JSON.parse(raw))
  } catch {
    return { ...DEFAULT_NOTIFICATION_PREFERENCES, timezone: detectTimezone() }
  }
}

export function saveLocalNotificationPreferences(prefs: NotificationPreferences): NotificationPreferences {
  const normalized = normalizeNotificationPreferences({
    ...prefs,
    updatedAt: prefs.updatedAt ?? new Date().toISOString(),
  })
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(NOTIFICATION_PREFS_STORAGE_KEY, JSON.stringify(normalized))
    }
  } catch {
    // Ignore storage failures.
  }
  return normalized
}

function rowToPrefs(row: Record<string, unknown>): NotificationPreferences {
  return normalizeNotificationPreferences({
    masterEnabled: row.master_enabled,
    quietHoursEnabled: row.quiet_hours_enabled,
    quietStartTime: row.quiet_start_time,
    quietEndTime: row.quiet_end_time,
    dailyStudyEnabled: row.daily_study_enabled,
    dailyStudyTime: row.daily_study_time,
    dailyStudyWeekdays: row.daily_study_weekdays,
    skipWhenCompleted: row.skip_when_completed,
    privacyHideDetails: row.privacy_hide_details,
    streakGuardEnabled: row.streak_guard_enabled,
    streakGuardTime: row.streak_guard_time,
    appUpdateEnabled: row.app_update_enabled,
    announcementsEnabled: row.announcements_enabled,
    timezone: row.timezone,
    updatedAt: row.updated_at,
  })
}

export async function loadCloudNotificationPreferences(userId: string): Promise<NotificationPreferences | null> {
  if (!userId) return null
  try {
    const { supabase } = await import('@/lib/supabase')
    if (!supabase) return null
    const { data, error } = await supabase
      .from('user_notification_preferences')
      .select(
        'master_enabled,quiet_hours_enabled,quiet_start_time,quiet_end_time,daily_study_enabled,daily_study_time,daily_study_weekdays,skip_when_completed,privacy_hide_details,streak_guard_enabled,streak_guard_time,app_update_enabled,announcements_enabled,timezone,updated_at',
      )
      .eq('user_id', userId)
      .eq('product', NOTIFICATION_PRODUCT)
      .maybeSingle()
    if (error || !data) return null
    return saveLocalNotificationPreferences(rowToPrefs(data as Record<string, unknown>))
  } catch {
    return null
  }
}

export async function saveCloudNotificationPreferences(
  userId: string,
  prefs: NotificationPreferences,
): Promise<boolean> {
  if (!userId) return false
  const normalized = normalizeNotificationPreferences(prefs)
  try {
    const { supabase } = await import('@/lib/supabase')
    if (!supabase) return false
    const { error } = await supabase
      .from('user_notification_preferences')
      .upsert(
        {
          user_id: userId,
          product: NOTIFICATION_PRODUCT,
          master_enabled: normalized.masterEnabled,
          quiet_hours_enabled: normalized.quietHoursEnabled,
          quiet_start_time: normalized.quietStartTime,
          quiet_end_time: normalized.quietEndTime,
          daily_study_enabled: normalized.dailyStudyEnabled,
          daily_study_time: normalized.dailyStudyTime,
          daily_study_weekdays: normalized.dailyStudyWeekdays,
          skip_when_completed: normalized.skipWhenCompleted,
          privacy_hide_details: normalized.privacyHideDetails,
          streak_guard_enabled: normalized.streakGuardEnabled,
          streak_guard_time: normalized.streakGuardTime,
          app_update_enabled: normalized.appUpdateEnabled,
          announcements_enabled: normalized.announcementsEnabled,
          timezone: normalized.timezone,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,product' },
      )
    return !error
  } catch {
    return false
  }
}

export async function getNativeNotificationPermission(): Promise<NotificationPermissionStatus | null> {
  if (!isNativeApp()) return null
  try {
    return await AppNotifications.getPermissionStatus()
  } catch {
    return null
  }
}

export async function requestNativeNotificationPermission(): Promise<NotificationPermissionStatus | null> {
  if (!isNativeApp()) return null
  try {
    return await AppNotifications.requestPermission()
  } catch {
    return null
  }
}

export async function openNativeNotificationSettings(): Promise<boolean> {
  if (!isNativeApp()) return false
  try {
    const res = await AppNotifications.openSystemSettings()
    return Boolean(res?.opened)
  } catch {
    return false
  }
}

export async function syncNativeNotificationSchedule(
  prefs: NotificationPreferences,
  context?: { todayCompleted?: boolean; currentStreak?: number },
): Promise<void> {
  if (!isNativeApp()) return
  try {
    await AppNotifications.syncPreferences({ prefs: JSON.stringify(prefs) })
    const items = buildLocalNotificationSchedule(prefs, new Date(), context)
    if (items.length === 0) {
      await AppNotifications.cancelAllLocalNotifications()
      return
    }
    await AppNotifications.scheduleLocalNotifications({ items })
  } catch {
    // Non-blocking native sync.
  }
}

export async function issuePushPullToken(deviceId: string): Promise<string> {
  try {
    const { supabase } = await import('@/lib/supabase')
    if (!supabase) return ''
    const { data, error } = await supabase.rpc('issue_app_notification_pull_token', {
      p_product: NOTIFICATION_PRODUCT,
      p_device_id: deviceId,
    })
    if (error || !data || typeof data !== 'object') return ''
    const token = typeof (data as { pullToken?: unknown }).pullToken === 'string'
      ? (data as { pullToken: string }).pullToken.trim()
      : ''
    if (token) {
      try {
        localStorage.setItem(PUSH_PULL_TOKEN_STORAGE_KEY, token)
      } catch {
        // Ignore storage errors.
      }
    }
    return token
  } catch {
    return ''
  }
}

export async function revokePushPullToken(deviceId: string): Promise<void> {
  try {
    localStorage.removeItem(PUSH_PULL_TOKEN_STORAGE_KEY)
  } catch {
    // Ignore storage errors.
  }
  try {
    const { supabase } = await import('@/lib/supabase')
    if (!supabase) return
    await supabase.rpc('revoke_app_notification_pull_token', {
      p_product: NOTIFICATION_PRODUCT,
      p_device_id: deviceId || 'android',
    })
  } catch {
    // Non-blocking cleanup on sign out.
  }
}

export async function syncNativeBackgroundAuth(params: {
  accessToken: string
  pullToken?: string
  deviceId: string
}): Promise<void> {
  if (!isNativeApp()) return
  if (authConfiguration.status !== 'ready') return
  try {
    await AppNotifications.syncBackgroundAuth({
      supabaseUrl: authConfiguration.url,
      supabaseKey: authConfiguration.publishableKey,
      accessToken: params.accessToken,
      pullToken: params.pullToken ?? '',
      deviceId: params.deviceId,
    })
  } catch {
    // Non-blocking.
  }
}

export async function clearNativeBackgroundAuth(deviceId: string): Promise<void> {
  if (!isNativeApp()) return
  try {
    await AppNotifications.syncBackgroundAuth({
      supabaseUrl: '',
      supabaseKey: '',
      accessToken: '',
      pullToken: '',
      deviceId,
    })
  } catch {
    // Non-blocking.
  }
}

function parseInboxNotification(raw: unknown): AppInboxNotification | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const id = typeof r.id === 'string' ? r.id.trim() : ''
  const title = typeof r.title === 'string' ? r.title.trim() : ''
  if (!id || !title) return null
  const category = r.category === 'app_update' || r.category === 'study_reminder' || r.category === 'wordbook_release'
    ? r.category
    : 'system_notice'
  const routeRaw = typeof r.actionRoute === 'string' ? r.actionRoute : 'inbox'
  const actionRoute: NotificationDeepLinkRoute = routeRaw === 'home' || routeRaw === 'study' || routeRaw === 'words' || routeRaw === 'update'
    ? routeRaw
    : 'inbox'
  return {
    id,
    category,
    title,
    body: typeof r.body === 'string' ? r.body : '',
    actionRoute,
    isTest: r.isTest === true,
    bypassQuietHours: r.bypassQuietHours === true,
    scheduledAt: typeof r.scheduledAt === 'string' ? r.scheduledAt : '',
    expiresAt: typeof r.expiresAt === 'string' ? r.expiresAt : '',
    isNew: r.isNew === true,
    deliveredAt: typeof r.deliveredAt === 'string' ? r.deliveredAt : '',
    readAt: typeof r.readAt === 'string' ? r.readAt : null,
    clickedAt: typeof r.clickedAt === 'string' ? r.clickedAt : null,
  }
}

export async function fetchAppNotifications(options: {
  deviceId: string
  versionCode?: number
  includeHistory?: boolean
}): Promise<AppInboxNotification[]> {
  try {
    const { supabase } = await import('@/lib/supabase')
    if (!supabase) return []
    const { data, error } = await supabase.rpc('fetch_app_notifications', {
      p_product: NOTIFICATION_PRODUCT,
      p_device_id: options.deviceId || 'web',
      p_platform: isNativeApp() ? 'android' : 'web',
      p_version_code: Math.max(0, Math.floor(options.versionCode || 0)),
      p_include_history: options.includeHistory ?? true,
    })
    if (error || !data || typeof data !== 'object') return []
    const list = (data as { notifications?: unknown }).notifications
    if (!Array.isArray(list)) return []
    return list.map(parseInboxNotification).filter((item): item is AppInboxNotification => item !== null)
  } catch {
    return []
  }
}

export async function ackAppNotification(
  campaignId: string,
  deviceId: string,
  event: 'read' | 'click',
): Promise<void> {
  try {
    const { supabase } = await import('@/lib/supabase')
    if (!supabase) return
    await supabase.rpc('ack_app_notification', {
      p_campaign_id: campaignId,
      p_device_id: deviceId || 'web',
      p_event: event,
    })
  } catch {
    // Non-critical receipt.
  }
}

export async function postNativeRemoteNotification(item: AppInboxNotification): Promise<void> {
  if (!isNativeApp()) return
  try {
    await AppNotifications.postRemoteNotification({
      id: item.id,
      category: item.category,
      title: item.title,
      body: item.body,
      actionRoute: item.actionRoute,
      isTest: Boolean(item.isTest || item.bypassQuietHours),
      bypassQuietHours: Boolean(item.bypassQuietHours),
    })
  } catch {
    // Non-blocking.
  }
}

export async function consumePendingNotificationRoute(): Promise<string> {
  if (!isNativeApp()) return ''
  try {
    const res = await AppNotifications.consumePendingRoute()
    return typeof res?.route === 'string' ? res.route : ''
  } catch {
    return ''
  }
}

export function subscribeNotificationEvents(handlers: {
  onTapped?: (route: string) => void
  onPermissionChanged?: (status: NotificationPermissionStatus) => void
}): () => void {
  if (!isNativeApp()) return () => {}
  let disposed = false
  const handles: Array<{ remove: () => Promise<void> }> = []

  if (handlers.onTapped) {
    void AppNotifications.addListener('notificationTapped', (ev) => {
      if (!disposed && ev?.route) handlers.onTapped?.(ev.route)
    }).then((h) => {
      if (disposed) void h.remove()
      else handles.push(h)
    }).catch(() => undefined)
  }
  if (handlers.onPermissionChanged) {
    void AppNotifications.addListener('permissionChanged', (ev) => {
      if (!disposed && ev) handlers.onPermissionChanged?.(ev)
    }).then((h) => {
      if (disposed) void h.remove()
      else handles.push(h)
    }).catch(() => undefined)
  }

  return () => {
    disposed = true
    handles.forEach((h) => void h.remove())
  }
}

function getNotificationPromptStorageKey(userId?: string): string {
  return userId ? `${NOTIFICATION_PROMPTED_VERSION_KEY}:${userId}` : NOTIFICATION_PROMPTED_VERSION_KEY
}

export function shouldShowNotificationPermissionPrompt(versionCode: number, userId?: string): boolean {
  if (!Number.isInteger(versionCode) || versionCode <= 0 || !userId) return false
  try {
    if (typeof localStorage === 'undefined') return false
    return localStorage.getItem(getNotificationPromptStorageKey(userId)) !== String(versionCode)
  } catch {
    return false
  }
}

export function markNotificationPermissionPrompted(versionCode: number, userId?: string): void {
  if (!Number.isInteger(versionCode) || versionCode <= 0 || !userId) return
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(getNotificationPromptStorageKey(userId), String(versionCode))
  } catch {
    // Ignore storage errors.
  }
}

export async function requestNativeBatteryOptimizationExemption(): Promise<{
  opened: boolean
  ignoringBatteryOptimizations: boolean
}> {
  if (!isNativeApp()) return { opened: false, ignoringBatteryOptimizations: true }
  try {
    return await AppNotifications.requestIgnoreBatteryOptimizations()
  } catch {
    return { opened: false, ignoringBatteryOptimizations: false }
  }
}

export async function openNativeExactAlarmSettings(): Promise<{
  opened: boolean
  canScheduleExactAlarms: boolean
}> {
  if (!isNativeApp()) return { opened: false, canScheduleExactAlarms: true }
  try {
    return await AppNotifications.openExactAlarmSettings()
  } catch {
    return { opened: false, canScheduleExactAlarms: false }
  }
}

export function triggerNativeHaptic(style: NativeHapticStyle = 'light'): void {
  if (!isNativeApp()) return
  void AppNotifications.triggerHaptic({ style }).catch(() => undefined)
}
