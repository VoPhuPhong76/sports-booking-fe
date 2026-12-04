import { ArrowUp, ArrowUpRight } from 'lucide-react'
import type { MouseEvent } from 'react'
import { Link } from 'react-router'
import type { AuthSnapshot } from '@/shared/auth/types'
import { env } from '@/shared/config/env'
import { BrandLogo } from './brand-logo'

const footerNavigation = { fromSiteFooter: true }
const currentYear = new Date().getFullYear()

export function SiteFooter({ user, status }: AuthSnapshot) {
  const customer = user?.roles.includes('CUSTOMER')
  const provider = user?.roles.includes('PROVIDER')
  const manager = provider || user?.roles.includes('ADMIN')

  function returnToTop(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return
    event.preventDefault()
    document.getElementById('dau-trang')?.focus({ preventScroll: true })
    window.scrollTo({
      top: 0,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    })
  }

  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-main">
          <div className="footer-identity">
            <Link
              className="footer-brand"
              to="/"
              state={footerNavigation}
              aria-label={env.appName + ' — về trang chủ'}
            >
              <BrandLogo inverse />
            </Link>
            <p>Tìm sân theo môn và khu vực, chọn giờ chơi và theo dõi lịch đặt ở một nơi.</p>
          </div>
          <nav className="footer-nav" aria-label="Khám phá sân ở chân trang">
            <h2>Khám phá</h2>
            <Link to="/courts" state={footerNavigation}>
              Danh sách sân
            </Link>
            <Link to="/#home-sports" state={footerNavigation}>
              Chọn môn thể thao
            </Link>
            <Link to="/#cach-dat-san" state={footerNavigation}>
              Hướng dẫn đặt sân
            </Link>
          </nav>
          <nav className="footer-nav" aria-label="Tài khoản ở chân trang">
            <h2>Tài khoản</h2>
            {user ? (
              <Link to="/account" state={footerNavigation}>
                Hồ sơ cá nhân
              </Link>
            ) : status === 'anonymous' ? (
              <Link to="/login" state={footerNavigation}>
                Đăng nhập tài khoản <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            ) : (
              <Link to="/account" state={footerNavigation}>
                Khôi phục phiên đăng nhập
              </Link>
            )}
            {(!user || customer) && (
              <Link to="/bookings" state={footerNavigation}>
                Tra cứu lịch đặt
              </Link>
            )}
            {customer && (
              <Link to="/payments" state={footerNavigation}>
                Lịch sử thanh toán
              </Link>
            )}
            {provider && (
              <Link to="/provider" state={footerNavigation}>
                Danh sách sân sở hữu
              </Link>
            )}
            {manager && (
              <Link to="/management" state={footerNavigation}>
                Quản lý lịch đặt
              </Link>
            )}
          </nav>
        </div>
        <div className="footer-utility">
          <small>
            © {currentYear} {env.appName}
          </small>
          <a className="footer-top" href="#dau-trang" onClick={returnToTop}>
            Về đầu trang{' '}
            <span>
              <ArrowUp size={15} aria-hidden="true" />
            </span>
          </a>
        </div>
      </div>
    </footer>
  )
}
