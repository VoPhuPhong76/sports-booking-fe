import { Link, isRouteErrorResponse, useRouteError } from 'react-router'
import { ErrorState } from '@/shared/components/page-state'

export function RouteError() {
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
      <Link className="button button-secondary" to="/">
        Về trang chủ
      </Link>
    </div>
  )
}
