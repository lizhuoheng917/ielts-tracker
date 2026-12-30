import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

import {
  WORKSPACE_PROFILE_BUCKETS_KEY,
  assignRecordProfileBucket,
  makeBucketKey,
  type WorkspaceBucketEntityKind,
  type WorkspaceProfileBucketMap,
} from './workspaceBuckets'
import type { WorkspaceProfileId } from './workspaceConfig'

interface WorkspaceBucketStore {
  buckets: WorkspaceProfileBucketMap
  assignBucket: (
    entityKind: WorkspaceBucketEntityKind,
    entityId: string,
    profileId: WorkspaceProfileId,
  ) => void
  removeBucket: (entityKind: WorkspaceBucketEntityKind, entityId: string) => void
  clearBuckets: () => void
}

export const useWorkspaceBucketStore = create<WorkspaceBucketStore>()(
  persist(
    (set) => ({
      buckets: {},
      assignBucket: (entityKind, entityId, profileId) =>
        set((state) => ({
          buckets: assignRecordProfileBucket(state.buckets, entityKind, entityId, profileId),
        })),
      removeBucket: (entityKind, entityId) =>
        set((state) => {
          const key = makeBucketKey(entityKind, entityId)
          if (!(key in state.buckets)) return state
          const next = { ...state.buckets }
          delete next[key]
          return { buckets: next }
        }),
      clearBuckets: () => set({ buckets: {} }),
    }),
    {
      name: WORKSPACE_PROFILE_BUCKETS_KEY,
      storage: createJSONStorage(() => localStorage),
    },
  ),
)
