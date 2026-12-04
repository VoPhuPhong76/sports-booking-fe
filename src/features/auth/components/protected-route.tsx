import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from '@/shared/auth/use-auth'
import { canAdmin } from '@/features/identity/access'
import { isAdminPath } from '@/shared/auth/workspace'
import { SessionRestoreState } from './session-restore-state'

export function ProtectedRoute({
  roles,
  permissions,
  adminWorkspace,
}: {
  roles?: string[]
  permissions?: string[]
  adminWorkspace?: boolean
}) {
  const auth = useAuth()
  const location = useLocation()
  if (auth.status === 'restoring' || auth.status === 'restore-unavailable')
    return <SessionRestoreState unavailable={auth.status === 'restore-unavailable'} />
  if (!auth.user) {
    return (
      <Navigate
        to={isAdminPath(location.pathname) ? '/admin/login' : '/login'}
        replace
        state={{ from: location.pathname + location.search }}
      />
    )
  }
  const forbidden = isAdminPath(location.pathname) && canAdmin(auth.user) ? '/admin/403' : '/403'
  if (roles && !roles.some((role) => auth.user?.roles.includes(role))) {
    return <Navigate to={forbidden} replace />
  }
  if (
    permissions &&
    !permissions.every((permission) => auth.user?.permissions.includes(permission))
  ) {
    return <Navigate to={forbidden} replace />
  }
  if (adminWorkspace && !canAdmin(auth.user)) {
    return <Navigate to={forbidden} replace />
  }
  return <Outlet />
}
