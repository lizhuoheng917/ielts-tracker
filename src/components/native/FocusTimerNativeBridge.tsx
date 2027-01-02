import { useEffect, useRef } from 'react'

import { useTimerStore } from '@/stores/timerStore'
import { useWorkspaceConfig } from '@/features/workspace/useWorkspaceConfig'
import {
  notifyFocusTimerFinishedInBackground,
  startNativeFocusTimerNotification,
  stopNativeFocusTimerNotification,
} from '@/lib/nativeFocusTimer'
import { triggerNativeHaptic } from '@/lib/nativeNotifications'
import { isNativeApp } from '@/lib/nativeRuntime'

export function FocusTimerNativeBridge() {
  const status = useTimerStore((s) => s.status)
  const mode = useTimerStore((s) => s.mode)
  const subject = useTimerStore((s) => s.subject)
  const presetMinutes = useTimerStore((s) => s.presetMinutes)
  const remainingSeconds = useTimerStore((s) => s.remainingSeconds)
  const elapsedSeconds = useTimerStore((s) => s.elapsedSeconds)
  const workspaceConfig = useWorkspaceConfig()
  const prevStatusRef = useRef(status)

  useEffect(() => {
    if (!isNativeApp()) return
    const subjectLabel = workspaceConfig.subjectLabels[subject] || '专注练习'
    const prev = prevStatusRef.current
    prevStatusRef.current = status

    if (status === 'running') {
      startNativeFocusTimerNotification({
        mode,
        subjectLabel,
        remainingSeconds,
        elapsedSeconds,
      })
      if (prev !== 'running') {
        triggerNativeHaptic('light')
      }
      return
    }

    stopNativeFocusTimerNotification()
    if (status === 'finished' && prev === 'running') {
      triggerNativeHaptic('success')
      notifyFocusTimerFinishedInBackground(subjectLabel, presetMinutes)
    } else if (prev === 'running' && (status === 'paused' || status === 'idle')) {
      triggerNativeHaptic('medium')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, mode, subject, presetMinutes])

  // Global clock reconciliation when timer page is not mounted.
  useEffect(() => {
    if (!isNativeApp() || status !== 'running') return
    const onResume = () => {
      if (document.visibilityState === 'visible') {
        useTimerStore.getState().syncFromClock()
      }
    }
    document.addEventListener('visibilitychange', onResume)
    window.addEventListener('focus', onResume)
    return () => {
      document.removeEventListener('visibilitychange', onResume)
      window.removeEventListener('focus', onResume)
    }
  }, [status])

  return null
}
