import { useLocation } from 'react-router'
import { isAdminPath, isProviderPath, workspacePaths } from '@/shared/auth/workspace'

export function useWorkspace() {
  const { pathname } = useLocation()
  return workspacePaths(isAdminPath(pathname), isProviderPath(pathname))
}
