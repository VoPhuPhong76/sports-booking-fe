import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from '@/shared/auth/use-auth'
import { LoadingState } from '@/shared/components/page-state'

export function ProtectedRoute({
  roles,
  permissions,
  anyPermissions,
}: {
  roles?: string[]
  permissions?: string[]
  anyPermissions?: string[]
}) {
  const auth = useAuth()
  const location = useLocation()
  if (auth.status === 'restoring') return <LoadingState label="Đang khôi phục phiên đăng nhập…" />
  if (!auth.user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }
  if (roles && !roles.some((role) => auth.user?.roles.includes(role))) {
    return <Navigate to="/403" replace />
  }
  if (
    permissions &&
    !permissions.every((permission) => auth.user?.permissions.includes(permission))
  ) {
    return <Navigate to="/403" replace />
  }
  if (
    anyPermissions &&
    !anyPermissions.some((permission) => auth.user?.permissions.includes(permission))
  ) {
    return <Navigate to="/403" replace />
  }
  return <Outlet />
}
