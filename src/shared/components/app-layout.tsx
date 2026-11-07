import { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { LogOut } from 'lucide-react'
import { logout } from '@/features/auth/api'
import { useAuth } from '@/shared/auth/use-auth'
import { env } from '@/shared/config/env'
import { initials } from '@/shared/utils/format'
import { Button } from './button'
import { canAdmin } from '@/features/identity/access'

const currentYear = new Date().getFullYear()

export function AppLayout() {
  const auth = useAuth()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [loggingOut, setLoggingOut] = useState(false)

  async function handleLogout() {
    setLoggingOut(true)
    await queryClient.cancelQueries()
    try {
      await logout()
    } catch {
      // Local session is already cleared even if the server is temporarily unavailable.
    } finally {
      queryClient.clear()
      setLoggingOut(false)
      navigate('/', { replace: true })
    }
  }

  return (
    <>
      <a className="skip-link" href="#main-content">
        Đến nội dung chính
      </a>
      <header className="site-header">
        <div className="container header-inner">
          <Link className="brand" to="/" aria-label={env.appName + ' — Trang chủ'}>
            <img src="/favicon.svg" alt="" width="38" height="38" />
            <span>
              {env.appName}
              <small>TÌM SÂN, VÀO TRẬN</small>
            </span>
          </Link>
          <nav aria-label="Điều hướng chính" className="main-nav">
            <NavLink
              className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}
              to="/courts"
            >
              Khám phá sân
            </NavLink>
            {auth.user?.roles.includes('PROVIDER') && (
              <NavLink
                className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}
                to="/provider"
              >
                Sân của tôi
              </NavLink>
            )}
          </nav>
          {canAdmin(auth.user) && (
            <NavLink className="nav-link" to="/admin">
              Quản trị
            </NavLink>
          )}
          <div className="header-actions">
            {auth.user ? (
              <>
                <Link to="/account" className="account-link">
                  <span className="avatar">{initials(auth.user.fullName)}</span>
                  <span className="account-name">{auth.user.fullName}</span>
                </Link>
                <Button
                  variant="ghost"
                  className="logout-button"
                  onClick={() => {
                    void handleLogout()
                  }}
                  busy={loggingOut}
                  aria-label="Đăng xuất"
                >
                  <LogOut size={18} aria-hidden="true" />
                </Button>
              </>
            ) : (
              <Link to="/login" className="button button-primary">
                Đăng nhập
              </Link>
            )}
          </div>
        </div>
      </header>
      <main id="main-content">
        <Outlet />
      </main>
      <footer className="site-footer">
        <div className="container footer-inner">
          <span>{env.appName} · Cùng nhau vào trận</span>
          <span>
            © {currentYear} {env.appName}
          </span>
        </div>
      </footer>
    </>
  )
}
