import { Link, isRouteErrorResponse, useRouteError } from 'react-router'
import { ErrorState } from '@/shared/components/page-state'
import { useWorkspace } from '@/shared/hooks/use-workspace'

export function RouteError() {
  const workspace = useWorkspace()
  const error = useRouteError()
  return (
    <div className="container page-container">
      <ErrorState
        error={error}
        title={
          isRouteErrorResponse(error) && error.status === 404
            ? 'Không tìm thấy trang'
            : 'Trang đang gặp sự cố'
        }
      />
      <Link className="button button-secondary" to={workspace.admin ? '/admin' : '/'}>
        {workspace.admin ? 'Về tổng quan quản trị' : 'Về trang chủ'}
      </Link>
    </div>
  )
}
