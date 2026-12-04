import { useLocation } from 'react-router'
import { isAdminPath, workspacePaths } from '@/shared/auth/workspace'

export function useWorkspace() {
  return workspacePaths(isAdminPath(useLocation().pathname))
}
