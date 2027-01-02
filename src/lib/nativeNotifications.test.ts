import { describe, expect, it, vi } from 'vitest'

const rpcMock = vi.fn().mockResolvedValue({ data: null, error: null })
vi.mock('@/lib/supabase', () => ({
  supabase: { rpc: rpcMock },
}))

import {
  ackAppNotification,
  buildLocalNotificationSchedule,
  DEFAULT_NOTIFICATION_PREFERENCES,
  isTimeInQuietHours,
  NOTIFICATION_PRODUCT,
  normalizeNotificationPreferences,
  resolveNotificationActionTarget,
} from './nativeNotifications'

describe('nativeNotifications (Tracker)', () => {
  it('stays isolated to the tracker product identifier', () => {
    expect(NOTIFICATION_PRODUCT).toBe('tracker')
  })

  it('normalizes malformed preferences safely', () => {
    const prefs = normalizeNotificationPreferences({
      dailyStudyTime: '99:99',
      dailyStudyWeekdays: [0, 2, 2, 8, 5],
      quietStartTime: '23:00',
      quietEndTime: '07:30',
      privacyHideDetails: true,
    })
    expect(prefs.dailyStudyTime).toBe(DEFAULT_NOTIFICATION_PREFERENCES.dailyStudyTime)
    expect(prefs.dailyStudyWeekdays).toEqual([2, 5])
    expect(prefs.quietStartTime).toBe('23:00')
    expect(prefs.quietEndTime).toBe('07:30')
    expect(prefs.privacyHideDetails).toBe(true)
  })

  it('detects cross-midnight and same-day quiet hours accurately', () => {
    const crossMidnight = { ...DEFAULT_NOTIFICATION_PREFERENCES, quietHoursEnabled: true, quietStartTime: '22:30', quietEndTime: '08:00' }
    expect(isTimeInQuietHours('23:15', crossMidnight)).toBe(true)
    expect(isTimeInQuietHours('07:59', crossMidnight)).toBe(true)
    expect(isTimeInQuietHours('12:00', crossMidnight)).toBe(false)

    const sameDay = { ...DEFAULT_NOTIFICATION_PREFERENCES, quietHoursEnabled: true, quietStartTime: '13:00', quietEndTime: '15:00' }
    expect(isTimeInQuietHours('13:30', sameDay)).toBe(true)
    expect(isTimeInQuietHours('16:00', sameDay)).toBe(false)
  })

  it('builds 7-day reminder alarms respecting weekdays, quiet hours, and privacy mode', () => {
    const now = new Date(2027, 0, 2, 9, 0, 0) // Saturday 09:00
    const prefs = normalizeNotificationPreferences({
      ...DEFAULT_NOTIFICATION_PREFERENCES,
      dailyStudyTime: '20:00',
      streakGuardTime: '21:30',
      privacyHideDetails: true,
      dailyStudyWeekdays: [6, 7], // Sat, Sun only
    })
    const items = buildLocalNotificationSchedule(prefs, now, { todayCompleted: true, currentStreak: 12 })
    // Today (day 0) skipped because todayCompleted = true; tomorrow (Sun) has daily + streak; remaining 5 days have streak only.
    const dailyItems = items.filter((item) => item.id >= 2100 && item.id < 2200)
    const streakItems = items.filter((item) => item.id >= 2200 && item.id < 2300)
    expect(dailyItems.length).toBe(1)
    expect(streakItems.length).toBe(6)
    expect(streakItems.every((item) => !item.body.includes('12'))).toBe(true)
  })

  it('maps notification action routes to Tracker paths and inbox dialog', () => {
    expect(resolveNotificationActionTarget('inbox')).toEqual({ kind: 'inbox' })
    expect(resolveNotificationActionTarget('timer')).toEqual({ kind: 'route', path: '/timer' })
    expect(resolveNotificationActionTarget('study')).toEqual({ kind: 'route', path: '/plans' })
    expect(resolveNotificationActionTarget('words')).toEqual({ kind: 'route', path: '/words' })
    expect(resolveNotificationActionTarget('update')).toEqual({ kind: 'route', path: '/settings' })
    expect(resolveNotificationActionTarget('home')).toEqual({ kind: 'route', path: '/' })
    expect(resolveNotificationActionTarget('unknown')).toEqual({ kind: 'route', path: '/' })
  })

  it('sends click (not clicked) to ack_app_notification RPC', async () => {
    rpcMock.mockClear()
    await ackAppNotification('campaign-1', 'android-dev', 'click')
    expect(rpcMock).toHaveBeenCalledWith('ack_app_notification', {
      p_campaign_id: 'campaign-1',
      p_device_id: 'android-dev',
      p_event: 'click',
    })
  })
})
