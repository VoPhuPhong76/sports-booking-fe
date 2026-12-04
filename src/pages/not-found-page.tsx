import { Link } from 'react-router'
import { useWorkspace } from '@/shared/hooks/use-workspace'

export function Component() {
  const workspace = useWorkspace()
  return (
    <div className="container status-page">
      <span className="status-number">404</span>
      <h1>{workspace.admin ? 'Không tìm thấy trang quản trị.' : 'Trang này chưa có trên sân.'}</h1>
      <p>
        {workspace.admin
          ? 'Đường dẫn có thể đã thay đổi. Vui lòng quay lại dashboard.'
          : 'Đường dẫn có thể đã thay đổi. Cùng quay lại khám phá sân nhé.'}
      </p>
      <Link className="button button-primary" to={workspace.admin ? workspace.home : '/courts'}>
        {workspace.admin ? 'Về tổng quan quản trị' : 'Khám phá sân'}
      </Link>
    </div>
  )
}
