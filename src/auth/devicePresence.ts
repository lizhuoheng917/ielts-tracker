import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { requireSupabase } from '@/lib/supabase'
import { isNativeApp } from '@/lib/nativeRuntime'

const DEVICE_PRESENCE_KEY = 'lexi-tracker-device-presence-v1'
const LEXI_APP_UA_PATTERN = /LexiApp\/[0-9.]+ \((Android|iOS);\s*(phone|tablet|desktop|other)(?:;\s*([^)]*))?\)/i
const EMULATOR_MODEL_PATTERN = /(sdk_gphone|emulator|generic_x86|android sdk built for|redroid)/i
const HEARTBEAT_MS = 60_000
const FOREGROUND_PRESENCE_DELAY_MS = 900
const MINIMUM_PRESENCE_REFRESH_GAP_MS = 15_000
export const ACTIVE_DEVICE_WINDOW_MS = 150_000
export const MAX_DEVICES_PER_PRODUCT = 5
export const INACTIVE_DEVICE_RETENTION_DAYS = 14
export const DEVICE_EVICTED_NOTICE_KEY = 'lexi-tracker-device-evicted-notice-v1'
export const TRACKER_DEVICE_EVICTED_MESSAGE = '当前账号在 Lexi Tracker 的登录设备已超过 5 台上限，本设备因较久未使用已自动下线，请重新登录。'

export type UserDevice = {
  deviceId: string
  product?: 'words' | 'tracker'
  deviceName: string
  deviceType: 'phone' | 'tablet' | 'computer' | 'other'
  browserName: string
  osName: string
  firstSeenAt: string
  lastSeenAt: string
  current: boolean
  active: boolean
}

export type DevicePresenceRegistrationResult =
  | { status: 'ok'; devices: UserDevice[]; evictedCount: number }
  | { status: 'evicted'; devices: UserDevice[]; evictedCount: 0 }

export function writeDeviceEvictedNotice(message: string): void {
  try {
    if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(DEVICE_EVICTED_NOTICE_KEY, message)
  } catch {
    // Ignore storage failures in restricted browsing modes.
  }
}

export function consumeDeviceEvictedNotice(): string {
  try {
    if (typeof sessionStorage === 'undefined') return ''
    const value = sessionStorage.getItem(DEVICE_EVICTED_NOTICE_KEY) || ''
    if (value) sessionStorage.removeItem(DEVICE_EVICTED_NOTICE_KEY)
    return value
  } catch {
    return ''
  }
}

type DeviceDescription = Pick<UserDevice, 'deviceName' | 'deviceType' | 'browserName' | 'osName'> & {
  userAgent: string
}

function browserStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

function createDeviceId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `tracker-device-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

/**
 * This is a per-browser installation id, not a fingerprint. It lets the
 * shared Lexi account show recent Tracker sessions without exposing hardware
 * identifiers or trying to correlate browser installations across products.
 */
export function getTrackerPresenceDeviceId(storage: Storage | null = browserStorage()): string {
  if (!storage) return createDeviceId()
  const existing = storage.getItem(DEVICE_PRESENCE_KEY)
  if (existing) return existing
  const created = createDeviceId()
  storage.setItem(DEVICE_PRESENCE_KEY, created)
  return created
}

export function clearTrackerPresenceDeviceId(storage: Storage | null = browserStorage()): void {
  storage?.removeItem(DEVICE_PRESENCE_KEY)
}

export function describeCurrentDevice(input?: { userAgent?: string; maxTouchPoints?: number; isNative?: boolean }): DeviceDescription {
  const userAgent = (input?.userAgent ?? navigator.userAgent).slice(0, 1000)
  const maxTouchPoints = input?.maxTouchPoints ?? navigator.maxTouchPoints ?? 0
  const ipad = /iPad/i.test(userAgent) || (/Macintosh/i.test(userAgent) && maxTouchPoints > 1)
  const iphone = /iPhone|iPod/i.test(userAgent)
  const android = /Android/i.test(userAgent)
  const androidPhone = android && /Mobile/i.test(userAgent)
  const fallbackDeviceType: UserDevice['deviceType'] = iphone || androidPhone
    ? 'phone'
    : ipad || android
      ? 'tablet'
      : /Windows|Macintosh|Linux/i.test(userAgent)
        ? 'computer'
        : 'other'
  const fallbackOsName = ipad || iphone
    ? 'iOS'
    : android
      ? 'Android'
      : /Windows/i.test(userAgent)
        ? 'Windows'
        : /Macintosh|Mac OS X/i.test(userAgent)
          ? 'macOS'
          : /Linux/i.test(userAgent)
            ? 'Linux'
            : '未知系统'

  const tokenMatch = userAgent.match(LEXI_APP_UA_PATTERN)
  const nativeRuntime = input?.isNative ?? isNativeApp()
  if (tokenMatch || nativeRuntime) {
    const tokenOs = (tokenMatch?.[1] || '').trim().toLowerCase()
    const tokenFormFactor = (tokenMatch?.[2] || '').trim().toLowerCase()
    const tokenModel = (tokenMatch?.[3] || '').trim()

    const osName = tokenOs === 'ios' ? 'iOS' : tokenOs === 'android' ? 'Android' : fallbackOsName
    const deviceType: UserDevice['deviceType'] = tokenFormFactor === 'tablet'
      ? 'tablet'
      : tokenFormFactor === 'phone'
        ? 'phone'
        : fallbackDeviceType
    const hardwareName = osName === 'iOS'
      ? deviceType === 'tablet' ? 'iPad' : 'iPhone'
      : osName === 'Android'
        ? deviceType === 'tablet' ? 'Android 平板' : 'Android 手机'
        : deviceType === 'computer' ? `${osName} 电脑` : '当前设备'
    const deviceName = tokenModel
      ? EMULATOR_MODEL_PATTERN.test(tokenModel)
        ? (deviceType === 'tablet' ? 'Android 平板模拟器' : 'Android 模拟器')
        : tokenModel
      : hardwareName

    return {
      deviceName,
      deviceType,
      browserName: 'Lexi App',
      osName,
      userAgent,
    }
  }

  const browserName = /MicroMessenger/i.test(userAgent)
    ? '微信浏览器'
    : /Edg\//i.test(userAgent)
      ? 'Edge'
      : /OPR\//i.test(userAgent)
        ? 'Opera'
        : /CriOS|Chrome\//i.test(userAgent)
          ? 'Chrome'
          : /FxiOS|Firefox\//i.test(userAgent)
            ? 'Firefox'
            : /Safari\//i.test(userAgent)
              ? 'Safari'
              : '浏览器'
  const hardwareName = iphone
    ? 'iPhone'
    : ipad
      ? 'iPad'
      : androidPhone
        ? 'Android 手机'
        : android
          ? 'Android 平板'
          : fallbackOsName === 'macOS'
            ? 'Mac'
            : fallbackOsName === 'Windows'
              ? 'Windows 电脑'
              : fallbackOsName === 'Linux'
                ? 'Linux 电脑'
                : '当前设备'
  return {
    deviceName: `${hardwareName} · ${browserName}`,
    deviceType: fallbackDeviceType,
    browserName,
    osName: fallbackOsName,
    userAgent,
  }
}

function deviceFromRow(row: Record<string, unknown>, currentDeviceId: string): UserDevice {
  const lastSeenAt = String(row.last_seen_at || '')
  const lastSeenTime = new Date(lastSeenAt).getTime()
  return {
    deviceId: String(row.device_id || ''),
    product: row.product === 'words' ? 'words' : 'tracker',
    deviceName: String(row.device_name || '未知设备'),
    deviceType: row.device_type === 'phone' || row.device_type === 'tablet' || row.device_type === 'computer'
      ? row.device_type
      : 'other',
    browserName: String(row.browser_name || '浏览器'),
    osName: String(row.os_name || '未知系统'),
    firstSeenAt: String(row.first_seen_at || ''),
    lastSeenAt,
    current: row.device_id === currentDeviceId,
    active: Number.isFinite(lastSeenTime) && Date.now() - lastSeenTime <= ACTIVE_DEVICE_WINDOW_MS,
  }
}

export function parseRegisterDevicePresenceResult(
  payload: unknown,
  currentDeviceId: string,
): DevicePresenceRegistrationResult {
  const record = payload && typeof payload === 'object' ? payload as Record<string, unknown> : {}
  if (record.status === 'evicted') {
    return { status: 'evicted', devices: [], evictedCount: 0 }
  }
  const rows = Array.isArray(record.devices) ? record.devices : []
  const evictedCount = typeof record.evictedCount === 'number' && Number.isFinite(record.evictedCount)
    ? Math.max(0, Math.floor(record.evictedCount))
    : 0
  return {
    status: 'ok',
    devices: rows
      .filter((row): row is Record<string, unknown> => Boolean(row && typeof row === 'object'))
      .map((row) => deviceFromRow(row, currentDeviceId)),
    evictedCount,
  }
}

export function useDevicePresence(userId?: string, options?: { onEvicted?: () => void }) {
  const [devices, setDevices] = useState<UserDevice[]>([])
  const [loading, setLoading] = useState(Boolean(userId))
  const [error, setError] = useState('')
  const currentDeviceId = useMemo(() => getTrackerPresenceDeviceId(), [])
  const refreshInFlight = useRef<Promise<void> | null>(null)
  const lastPresenceRefreshAt = useRef(0)
  const evictedUserIdRef = useRef<string | null>(null)
  const onEvictedRef = useRef(options?.onEvicted)
  onEvictedRef.current = options?.onEvicted

  const refresh = useCallback((touchCurrent = true) => {
    if (!userId) return Promise.resolve()
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setLoading(false)
      return Promise.resolve()
    }
    if (refreshInFlight.current) return refreshInFlight.current

    const task = (async () => {
      try {
        const client = requireSupabase()
        if (touchCurrent) {
          const description = describeCurrentDevice()
          const { data, error: rpcError } = await client.rpc('register_user_device_presence', {
            p_device_id: currentDeviceId,
            p_product: 'tracker',
            p_device_name: description.deviceName,
            p_device_type: description.deviceType,
            p_browser_name: description.browserName,
            p_os_name: description.osName,
            p_user_agent: description.userAgent,
          })
          if (rpcError) throw rpcError
          lastPresenceRefreshAt.current = Date.now()
          const result = parseRegisterDevicePresenceResult(data, currentDeviceId)
          if (result.status === 'evicted') {
            setDevices([])
            setError('')
            if (evictedUserIdRef.current !== userId) {
              evictedUserIdRef.current = userId
              onEvictedRef.current?.()
            }
            return
          }
          setDevices(result.devices)
          setError('')
          return
        }
        const { data, error: selectError } = await client
          .from('user_devices')
          .select('device_id,product,device_name,device_type,browser_name,os_name,first_seen_at,last_seen_at')
          .eq('product', 'tracker')
          .order('last_seen_at', { ascending: false })
        if (selectError) throw selectError
        setDevices((data || []).map((row) => deviceFromRow(row, currentDeviceId)))
        setError('')
      } catch {
        // Device names are a convenience. Do not surface provider internals in
        // the personal center if this low-priority request fails.
        setError('暂时无法读取设备状态，请稍后重试。')
      } finally {
        setLoading(false)
      }
    })()
    refreshInFlight.current = task
    void task.finally(() => {
      if (refreshInFlight.current === task) refreshInFlight.current = null
    })
    return task
  }, [currentDeviceId, userId])

  useEffect(() => {
    if (!userId) {
      evictedUserIdRef.current = null
      setDevices([])
      setLoading(false)
      setError('')
      return
    }

    evictedUserIdRef.current = null
    setLoading(true)
    void refresh(true)
    let foregroundTimer: number | undefined
    const scheduleForegroundRefresh = () => {
      if (document.visibilityState !== 'visible') return
      if (Date.now() - lastPresenceRefreshAt.current < MINIMUM_PRESENCE_REFRESH_GAP_MS) return
      if (foregroundTimer !== undefined) window.clearTimeout(foregroundTimer)
      foregroundTimer = window.setTimeout(() => {
        foregroundTimer = undefined
        if (
          document.visibilityState === 'visible'
          && Date.now() - lastPresenceRefreshAt.current >= MINIMUM_PRESENCE_REFRESH_GAP_MS
        ) {
          void refresh(true)
        }
      }, FOREGROUND_PRESENCE_DELAY_MS)
    }
    const heartbeat = window.setInterval(() => {
      if (
        document.visibilityState === 'visible'
        && Date.now() - lastPresenceRefreshAt.current >= HEARTBEAT_MS
      ) {
        void refresh(true)
      }
    }, HEARTBEAT_MS)
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        if (foregroundTimer !== undefined) window.clearTimeout(foregroundTimer)
        foregroundTimer = undefined
        return
      }
      scheduleForegroundRefresh()
    }
    const onOnline = () => scheduleForegroundRefresh()
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('online', onOnline)
    return () => {
      window.clearInterval(heartbeat)
      if (foregroundTimer !== undefined) window.clearTimeout(foregroundTimer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('online', onOnline)
    }
  }, [refresh, userId])

  return {
    devices,
    activeDevices: devices.filter((device) => device.active),
    currentDeviceId,
    loading,
    error,
    refresh: () => refresh(true),
  }
}

export async function removeCurrentDevicePresence(userId: string): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return
  const { error } = await requireSupabase()
    .from('user_devices')
    .delete()
    .eq('user_id', userId)
    .eq('device_id', getTrackerPresenceDeviceId())
  if (error) throw error
}
