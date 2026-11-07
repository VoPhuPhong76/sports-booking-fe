import { Link } from 'react-router'
import { useAuth } from '@/shared/auth/use-auth'
import { can } from '../access'
import { adminLinks } from '../components/admin-navigation'
export function Component() {
  const { user } = useAuth()
  return (
    <div className="identity-stack">
      <p className="eyebrow">IDENTITY</p>
      <h1>Quản trị hệ thống</h1>
      <p>
        Quản lý tài khoản, vai trò và quyền truy cập. Các chức năng hiển thị theo quyền của bạn.
      </p>
      <div className="admin-card-grid">
        {adminLinks
          .filter((link) => can(user, link.permission))
          .map((link) => (
            <Link key={link.path} className="content-panel identity-stack" to={link.path}>
              <h2>{link.title}</h2>
              <p>{link.description}</p>
              <span>Xem chi tiết →</span>
            </Link>
          ))}
      </div>
    </div>
  )
}
