import { useSettingsStore } from '@/stores/settingsStore'
import {
  createWorkspaceConfigFromPreset,
  type WorkspaceConfig,
} from './workspaceConfig'

const DEFAULT_WORKSPACE_CONFIG: WorkspaceConfig = createWorkspaceConfigFromPreset('ielts')

export function useWorkspaceConfig(): WorkspaceConfig {
  return useSettingsStore((state) => state.workspaceConfig ?? DEFAULT_WORKSPACE_CONFIG)
}
