import { useEffect, useState } from 'react'
import { Bell } from 'lucide-react'

import { useAuth } from '@/auth/authContext'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useTrackerOnboarding } from '@/features/onboarding/onboardingContext'
import {
  getNativeUpdateState,
  subscribeNativeUpdateState,
} from '@/lib/nativeAppUpdater'
import {
  markNotificationPermissionPrompted,
  openNativeNotificationSettings,
  shouldShowNotificationPermissionPrompt,
} from '@/lib/nativeNotifications'
import { isNativeApp } from '@/lib/nativeRuntime'
import {
  markWebNotificationPrompted,
  shouldShowWebNotificationPrompt,
  showWebNotification,
} from '@/lib/webNotifications'
import { useNotifications } from './notificationsContext'

const WEB_GUIDE_VERSION = 'v1'

export function NotificationPermissionGuideModal() {
  const native = isNativeApp()
  const { status: authStatus, user } = useAuth()
  const { hasActiveOnboardingModal } = useTrackerOnboarding()
  const {
    prefs,
    permission,
    webSupport,
    requestPermission,
    requestWebPermission,
  } = useNotifications()

  const [open, setOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [nativeVersionCode, setNativeVersionCode] = useState<number>(
    () => getNativeUpdateState().currentVersion?.versionCode ?? 0,
  )

  useEffect(() => {
    if (!native) return
    return subscribeNativeUpdateState(() => {
      const code = getNativeUpdateState().currentVersion?.versionCode ?? 0
      if (code > 0) setNativeVersionCode(code)
    })
  }, [native])

  useEffect(() => {
    if (authStatus !== 'signed-in' || !user?.id || hasActiveOnboardingModal) {
      return
    }
    if (native) {
      if (permission === null || nativeVersionCode <= 0) return
      if (permission.granted) {
        markNotificationPermissionPrompted(nativeVersionCode, user.id)
        setOpen(false)
        return
      }
      if (shouldShowNotificationPermissionPrompt(nativeVersionCode, user.id)) {
        setOpen(true)
      }
      return
    }
    if (!webSupport.supported || webSupport.permission !== 'default') {
      return
    }
    if (shouldShowWebNotificationPrompt(WEB_GUIDE_VERSION, user.id)) {
      setOpen(true)
    }
  }, [
    authStatus,
    hasActiveOnboardingModal,
    native,
    nativeVersionCode,
    permission,
    user?.id,
    webSupport.permission,
    webSupport.supported,
  ])

  const markPromptHandled = () => {
    if (!user?.id) return
    if (native) {
      if (nativeVersionCode > 0) {
        markNotificationPermissionPrompted(nativeVersionCode, user.id)
      }
    } else {
      markWebNotificationPrompted(WEB_GUIDE_VERSION, user.id)
    }
  }

  const handleDismiss = () => {
    markPromptHandled()
    setOpen(false)
  }

  const handleEnable = async () => {
    setSubmitting(true)
    try {
      if (native) {
        if (permission?.canRequest) {
          const next = await requestPermission()
          if (next?.granted) {
            markPromptHandled()
            setOpen(false)
            return
          }
          if (!next?.canRequest) {
            await openNativeNotificationSettings()
          }
        } else {
          await openNativeNotificationSettings()
        }
        markPromptHandled()
        setOpen(false)
        return
      }

      const next = await requestWebPermission()
      markPromptHandled()
      setOpen(false)
      if (next.permission === 'granted') {
        void showWebNotification({
          title: 'Lexi Tracker 通知已开启',
          body: `将在每日 ${prefs.dailyStudyTime} 提醒你备考进度与重要公告。`,
          tag: 'lexi-tracker-guide-test',
          route: 'home',
        })
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) handleDismiss()
      }}
    >
      <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 pr-8">
            <span
              aria-hidden="true"
              className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"
            >
              <Bell className="size-4" />
            </span>
            <span>开启学习与更新通知</span>
          </DialogTitle>
          <DialogDescription className="pt-1 leading-6">
            {native
              ? '检测到当前设备的系统通知尚未开启。允许后可及时接收每日备考提醒、断签保护以及新版本更新通知。'
              : '检测到当前设备支持系统通知。允许后可及时接收每日备考提醒、重要公告以及后台 AI 生成完成通知。'}
          </DialogDescription>
        </DialogHeader>

        <DialogFooter className="flex-row items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={submitting}
            onClick={handleDismiss}
          >
            暂不开启
          </Button>
          <Button
            type="button"
            disabled={submitting}
            onClick={() => {
              void handleEnable()
            }}
          >
            一键开启通知
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
