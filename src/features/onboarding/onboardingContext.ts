import { createContext, useContext } from 'react'

export interface TrackerOnboardingContextValue {
  openOnboardingReplay: () => void
  checklistDismissed: boolean
  dismissChecklist: () => void
  guestBannerDismissed: boolean
  dismissGuestBanner: () => void
  hasActiveOnboardingModal: boolean
}

const noop = () => undefined

export const TrackerOnboardingContext = createContext<TrackerOnboardingContextValue>({
  openOnboardingReplay: noop,
  checklistDismissed: false,
  dismissChecklist: noop,
  guestBannerDismissed: false,
  dismissGuestBanner: noop,
  hasActiveOnboardingModal: false,
})

export function useTrackerOnboarding() {
  return useContext(TrackerOnboardingContext)
}
