import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { useWorkspace } from '@/shared/hooks/use-workspace'
import { NavigationEffects } from '@/shared/components/navigation-effects'
import { BrandLogo } from '@/shared/components/brand-logo'
import { env } from '@/shared/config/env'
import '@/features/auth/pages/admin-login.css'
export function AuthPanel({
  title,
  children,
  publicLinks = true,
}: {
  title: string
  children: ReactNode
  publicLinks?: boolean
}) {
  const workspace = useWorkspace()
  const adminAccess = workspace.admin && publicLinks
  return (
    <div
      className={adminAccess ? 'admin-recovery' : undefined}
      role={adminAccess ? 'main' : undefined}
      id={adminAccess ? 'main-content' : undefined}
      tabIndex={adminAccess ? -1 : undefined}
    >
      <div className="container page-container identity-auth">
        {adminAccess && (
          <Link
            to={workspace.login}
            className="admin-recovery-brand"
            aria-label={env.appName + ' — Đăng nhập quản trị'}
          >
            <BrandLogo />
          </Link>
        )}
        <p className="eyebrow">{workspace.admin ? 'QUẢN TRỊ SÂN VIỆT' : 'TÀI KHOẢN SÂN VIỆT'}</p>
        <h1>{title}</h1>
        <section className="content-panel identity-stack">{children}</section>
        {publicLinks && (
          <nav className="identity-actions" aria-label="Hỗ trợ tài khoản">
            <Link to={workspace.login}>Đăng nhập</Link>
            {!workspace.admin && <Link to="/register">Đăng ký</Link>}
            <Link to={workspace.forgotPassword}>Quên mật khẩu</Link>
            {!workspace.admin && <Link to="/resend-verification">Gửi lại email kích hoạt</Link>}
          </nav>
        )}
      </div>
      {adminAccess && <NavigationEffects />}
    </div>
  )
}
