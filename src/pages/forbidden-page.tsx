import { Link } from 'react-router'
import { useWorkspace } from '@/shared/hooks/use-workspace'

export function Component() {
  const workspace = useWorkspace()
  return (
    <div className="container status-page">
      <span className="status-number">403</span>
      <h1>Bạn chưa có quyền truy cập.</h1>
      <p>Trang này dành cho tài khoản có vai trò phù hợp.</p>
      <Link className="button button-primary" to={workspace.home}>
        {workspace.admin ? 'Về tổng quan quản trị' : 'Về trang chủ'}
      </Link>
    </div>
  )
}
