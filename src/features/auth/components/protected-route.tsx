import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from '@/shared/auth/use-auth'
import { SessionRestoreState } from './session-restore-state'

export function ProtectedRoute({ roles }: { roles?: string[] }) {
  const auth = useAuth()
  const location = useLocation()
  if (auth.status === 'restoring' || auth.status === 'restore-unavailable')
    return <SessionRestoreState unavailable={auth.status === 'restore-unavailable'} />
  if (!auth.user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }
  if (roles && !roles.some((role) => auth.user?.roles.includes(role))) {
    return <Navigate to="/403" replace />
  }
  return <Outlet />
}
