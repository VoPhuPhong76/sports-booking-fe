import type { ReactNode } from 'react'
import { Link } from 'react-router'
export function AuthPanel({
  title,
  children,
  publicLinks = true,
}: {
  title: string
  children: ReactNode
  publicLinks?: boolean
}) {
  return (
    <div className="container page-container identity-auth">
      <p className="eyebrow">TÀI KHOẢN SÂN VIỆT</p>
      <h1>{title}</h1>
      <section className="content-panel identity-stack">{children}</section>
      {publicLinks && (
        <nav className="identity-actions" aria-label="Hỗ trợ tài khoản">
          <Link to="/login">Đăng nhập</Link>
          <Link to="/register">Đăng ký</Link>
          <Link to="/forgot-password">Quên mật khẩu</Link>
          <Link to="/resend-verification">Gửi lại email kích hoạt</Link>
        </nav>
      )}
    </div>
  )
}
